import type { InterceptorBreakdownEntryDTO, LlmMessageDTO } from "lumiverse-spindle-types";
import { estimateTokens, formatAnchorQuote, normalizeNameKey, stableHash, uniqueStrings } from "./engine";
import type {
  ArcRecord,
  ChapterRecord,
  LedgerFact,
  LedgerRelation,
  LedgerSecret,
  LedgerThread,
  LedgerTimelineV1,
  LumiMemorySettings,
  PromptCompilationPreview,
  SelectedRecallDebug,
  VerbatimAnchor,
  VolumeRecord,
} from "./types";

export interface PromptCompilerInput {
  messages: readonly LlmMessageDTO[];
  timeline: LedgerTimelineV1;
  settings: LumiMemorySettings;
  externalPresentCast?: readonly string[];
  queryVector?: readonly number[] | null;
  previousCompiledMessageHashes?: readonly string[] | null;
  previousCompiledMessageTokens?: readonly number[] | null;
  previousPrefixBoundary?: number | null;
}

export interface CompiledPromptOutput {
  messages: LlmMessageDTO[];
  breakdown: InterceptorBreakdownEntryDTO[];
  preview: PromptCompilationPreview;
  chronicleSignature: string;
  compiledMessageHashes: string[];
  compiledMessageTokens: number[];
  prefixBoundary: number;
  previousPrefixPreserved: boolean;
  exactCommonPrefixChars: number;
  exactCommonPrefixRatio: number;
  totalPromptChars: number;
}

function messageText(msg: LlmMessageDTO): string {
  if (typeof msg.content === "string") return msg.content;
  if (!Array.isArray(msg.content)) return "";
  return msg.content
    .map((part) => (part.type === "text" ? part.text : ""))
    .filter(Boolean)
    .join("\n");
}

function isChatHistoryMessage(msg: LlmMessageDTO): boolean {
  return Boolean(msg.__isChatHistory) || typeof msg.sourceMessageId === "string";
}

export function renderVolumeBlock(volume: VolumeRecord, header: string): string {
  return `${header} Volume ${volume.number}: ${volume.title}\n${volume.summary}`;
}

/**
 * Deterministic, byte-stable rendering for a sealed Arc.
 * Never depends on dynamic timestamps or later state so KV cache stays intact.
 */
export function renderArcBlock(arc: ArcRecord, header: string): string {
  return `${header} Arc ${arc.number}: ${arc.title}\n${arc.summary}`;
}

/**
 * Deterministic, byte-stable rendering for a sealed Chapter.
 * Never depends on dynamic timestamps or later state so KV cache stays intact.
 */
export function renderChapterBlock(chapter: ChapterRecord, header: string): string {
  return `${header} Chapter ${chapter.number}: ${chapter.title}\n${chapter.deltaSummary}`;
}

export function chronicleSignatureFor(timeline: Pick<LedgerTimelineV1, "volumes" | "arcs" | "chapters">): string {
  const volSig = [...(timeline.volumes ?? [])]
    .sort((a, b) => a.number - b.number)
    .map((v) => `V${v.number}:${stableHash(v.title + "\n" + v.summary)}`)
    .join("|");
  const arcSig = timeline.arcs
    .filter((a) => !a.consolidatedIntoVolumeId)
    .sort((a, b) => a.number - b.number)
    .map((a) => `A${a.number}:${stableHash(a.title + "\n" + a.summary)}`)
    .join("|");
  const chapSig = timeline.chapters
    .filter((c) => !c.consolidatedIntoArcId)
    .sort((a, b) => a.number - b.number)
    .map((c) => `C${c.number}:${stableHash(c.title + "\n" + c.deltaSummary)}`)
    .join("|");
  return stableHash(`${volSig}##${arcSig}##${chapSig}`);
}

function tokenizeWords(text: string): Set<string> {
  const words = text.toLocaleLowerCase().match(/[a-z0-9']{3,}/g) ?? [];
  return new Set(words);
}

function lexicalOverlapScore(queryTokens: ReadonlySet<string>, candidateText: string): number {
  if (queryTokens.size === 0) return 0;
  const candTokens = tokenizeWords(candidateText);
  if (candTokens.size === 0) return 0;
  let hits = 0;
  for (const token of candTokens) {
    if (queryTokens.has(token)) hits += 1;
  }
  return Math.min(1, hits / Math.min(6, Math.max(1, candTokens.size)));
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? Math.max(0, dot / denom) : 0;
}

function entityOverlapCount(presentSet: ReadonlySet<string>, entities: readonly string[]): number {
  let hits = 0;
  for (const ent of entities) {
    if (presentSet.has(normalizeNameKey(ent))) hits += 1;
  }
  return hits;
}

function buildEntityCentralityMap(timeline: LedgerTimelineV1): Map<string, number> {
  const counts = new Map<string, number>();
  const bump = (entities: readonly string[], weight: number) => {
    for (const ent of entities) {
      const key = normalizeNameKey(ent);
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + weight);
    }
  };
  for (const thread of Object.values(timeline.reduced.threads)) {
    if (thread.status === "open") bump(thread.entities, thread.urgency === "high" ? 3 : 2);
  }
  for (const anchor of Object.values(timeline.reduced.anchors)) {
    if (anchor.status === "active") bump(anchor.entities, 2);
  }
  for (const secret of Object.values(timeline.reduced.secrets)) {
    if (secret.status === "active") bump([...secret.knownBy, ...secret.concealedFrom, ...secret.entities], 2);
  }
  for (const rel of Object.values(timeline.reduced.relations)) {
    if (rel.status === "active") bump([rel.from, rel.to], 1);
  }
  return counts;
}

function semanticBoost(
  timeline: LedgerTimelineV1,
  embeddingKey: string,
  queryVector: readonly number[] | null | undefined,
): number {
  if (!queryVector || queryVector.length === 0) return 0;
  const rec = timeline.embeddings[embeddingKey];
  if (!rec || rec.vector.length !== queryVector.length) return 0;
  return cosineSimilarity(queryVector, rec.vector) * 28;
}

interface DynamicSelectionResult {
  blockText: string | null;
  tokens: number;
  debug: SelectedRecallDebug;
}

export function buildDynamicRecallBlock(input: {
  timeline: LedgerTimelineV1;
  settings: LumiMemorySettings;
  recentMessages: readonly LlmMessageDTO[];
  externalPresentCast?: readonly string[];
  queryVector?: readonly number[] | null;
}): DynamicSelectionResult {
  const { timeline, settings, recentMessages, queryVector } = input;
  const reduced = timeline.reduced;
  const recentText = recentMessages.map(messageText).join("\n");
  const queryTokens = tokenizeWords(recentText);
  const recentLower = recentText.toLocaleLowerCase();

  // Discover present cast: recorded scene cast + optional external cast + known entities mentioned in latest turns.
  const knownEntityNames = uniqueStrings([
    ...reduced.scene.presentCast,
    ...(input.externalPresentCast ?? []),
    ...Object.values(reduced.relations).flatMap((r) => [r.from, r.to]),
    ...Object.values(reduced.secrets).flatMap((s) => [...s.knownBy, ...s.concealedFrom]),
  ]);

  const speakerNames = recentMessages
    .map((m) => (typeof m.name === "string" ? m.name.trim() : ""))
    .filter(Boolean);

  const detectedInRecent = knownEntityNames.filter((name) => {
    const k = normalizeNameKey(name);
    return k.length >= 2 && recentLower.includes(k);
  });

  const presentCast = uniqueStrings([
    ...reduced.scene.presentCast,
    ...(input.externalPresentCast ?? []),
    ...speakerNames,
    ...detectedInRecent,
  ]);
  const presentSet = new Set(presentCast.map(normalizeNameKey));
  const centrality = buildEntityCentralityMap(timeline);

  // 1. Score active verbatim anchors (high retention floor — never evicted just for age!).
  const scoredAnchors: Array<{ item: VerbatimAnchor; score: number }> = Object.values(reduced.anchors)
    .filter((a) => a.status === "active")
    .map((item) => {
      let score = 20; // High baseline floor for immutable verbatim anchors.
      if (item.pinned) score += 100;
      score += entityOverlapCount(presentSet, item.entities) * 30;
      score += lexicalOverlapScore(queryTokens, `${item.quote} ${item.note}`) * 20;
      score += semanticBoost(timeline, `anchor:${item.id}`, queryVector);
      return { item, score };
    })
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
    .slice(0, settings.maxAnchorsInRecall);

  // 2. Epistemic secret filtering: strict non-leakage when no knower is present!
  const allActiveSecrets = Object.values(reduced.secrets).filter((s) => s.status === "active");
  let omittedSecretCount = 0;
  const scoredSecrets: Array<{ item: LedgerSecret; score: number }> = [];
  for (const secret of allActiveSecrets) {
    const knowerPresent =
      secret.knownBy.length === 0 ||
      secret.knownBy.some((knower) => presentSet.has(normalizeNameKey(knower)));
    const strictBlocked = settings.epistemicStrictMode && presentSet.size > 0 && !knowerPresent && !secret.pinned;
    if (strictBlocked) {
      omittedSecretCount += 1;
      continue;
    }
    let score = 15;
    if (secret.pinned) score += 100;
    if (knowerPresent) score += 32;
    score += entityOverlapCount(presentSet, [...secret.knownBy, ...secret.concealedFrom, ...secret.entities]) * 18;
    score += lexicalOverlapScore(queryTokens, secret.summary) * 16;
    score += semanticBoost(timeline, `secret:${secret.id}`, queryVector);
    scoredSecrets.push({ item: secret, score });
  }
  scoredSecrets.sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id));

  // 3. Score open threads by urgency + entity overlap + centrality (NOT edit recency!).
  const scoredThreads: Array<{ item: LedgerThread; score: number }> = Object.values(reduced.threads)
    .filter((t) => t.status === "open")
    .map((item) => {
      let score = item.urgency === "high" ? 28 : item.urgency === "medium" ? 16 : 8;
      if (item.pinned) score += 100;
      score += entityOverlapCount(presentSet, item.entities) * 28;
      score += lexicalOverlapScore(queryTokens, `${item.title} ${item.summary}`) * 18;
      score += semanticBoost(timeline, `thread:${item.id}`, queryVector);
      return { item, score };
    })
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
    .slice(0, settings.maxThreadsInRecall);

  // 4. Score active relations connected to present cast or recent dialogue.
  const scoredRelations: Array<{ item: LedgerRelation; score: number }> = Object.values(reduced.relations)
    .filter((r) => r.status === "active")
    .map((item) => {
      const fromPresent = presentSet.has(normalizeNameKey(item.from));
      const toPresent = presentSet.has(normalizeNameKey(item.to));
      let score = 0;
      if (item.pinned) score += 100;
      if (fromPresent && toPresent) score += 50;
      else if (fromPresent || toPresent) score += 24;
      score += lexicalOverlapScore(queryTokens, `${item.from} ${item.to} ${item.stance} ${item.summary}`) * 14;
      return { item, score };
    })
    .filter((entry) => entry.score > 0 || presentSet.size === 0)
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
    .slice(0, settings.maxRelationsInRecall);

  // 5. Score active facts by centrality + scene overlap + lexical/semantic match (superseded/retracted excluded!).
  const scoredFacts: Array<{ item: LedgerFact; score: number }> = Object.values(reduced.facts)
    .filter((f) => f.status === "active")
    .map((item) => {
      let score = 4 + item.confidence * 6;
      if (item.pinned) score += 100;
      score += entityOverlapCount(presentSet, item.entities) * 26;
      const graphDegree = item.entities.reduce((sum, ent) => sum + (centrality.get(normalizeNameKey(ent)) ?? 0), 0);
      score += Math.min(20, graphDegree * 3);
      score += lexicalOverlapScore(queryTokens, item.text) * 20;
      score += semanticBoost(timeline, `fact:${item.id}`, queryVector);
      return { item, score };
    })
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id))
    .slice(0, settings.maxFactsInRecall);

  // Assemble under dynamicTokenBudget in strict priority order.
  const lines: string[] = [];
  const headerLine = settings.dynamicBlockHeader;
  let usedTokens = estimateTokens(headerLine);
  const budget = settings.dynamicTokenBudget;

  const tryPush = (line: string): boolean => {
    const cost = estimateTokens(line);
    if (usedTokens + cost > budget) return false;
    lines.push(line);
    usedTokens += cost;
    return true;
  };

  // Scene line
  const sceneParts: string[] = [];
  if (reduced.scene.location) sceneParts.push(`Location: ${reduced.scene.location}`);
  if (reduced.scene.timeCue) sceneParts.push(`Time: ${reduced.scene.timeCue}`);
  if (presentCast.length > 0) sceneParts.push(`Present: ${presentCast.join(", ")}`);
  if (reduced.scene.mood) sceneParts.push(`Tone: ${reduced.scene.mood}`);
  if (sceneParts.length > 0) {
    tryPush(`Scene — ${sceneParts.join(" | ")}`);
  }

  const includedAnchors: SelectedRecallDebug["includedAnchors"] = [];
  if (scoredAnchors.length > 0) {
    const sectionLines: string[] = [];
    for (const { item, score } of scoredAnchors) {
      const note = item.note ? ` (${item.note})` : "";
      const line = `- [${item.kind}] ${formatAnchorQuote(item.quote)}${note}`;
      if (usedTokens + estimateTokens(line) + (sectionLines.length === 0 ? 6 : 0) > budget) break;
      sectionLines.push(line);
      usedTokens += estimateTokens(line);
      includedAnchors.push({ id: item.id, score: Math.round(score), quote: item.quote });
    }
    if (sectionLines.length > 0) {
      lines.push("Verbatim Anchors (preserve exact details):", ...sectionLines);
      usedTokens += 6;
    }
  }

  const includedSecrets: SelectedRecallDebug["includedSecrets"] = [];
  if (scoredSecrets.length > 0) {
    const sectionLines: string[] = [];
    for (const { item, score } of scoredSecrets) {
      const known = item.knownBy.length > 0 ? `Known by: ${item.knownBy.join(", ")}` : "Known by: restricted";
      const hidden = item.concealedFrom.length > 0 ? ` | Concealed from: ${item.concealedFrom.join(", ")}` : "";
      const falseStr =
        item.falseBeliefs.length > 0
          ? ` | False beliefs: ${item.falseBeliefs.map((fb) => `${fb.actor} believes "${fb.belief}"`).join("; ")}`
          : "";
      const line = `- ${item.summary} (${known}${hidden}${falseStr})`;
      if (usedTokens + estimateTokens(line) + (sectionLines.length === 0 ? 14 : 0) > budget) break;
      sectionLines.push(line);
      usedTokens += estimateTokens(line);
      includedSecrets.push({ id: item.id, score: Math.round(score), summary: item.summary, knownBy: [...item.knownBy] });
    }
    if (sectionLines.length > 0) {
      lines.push(
        "Epistemic Boundaries (characters who do NOT know a secret MUST NOT act on it):",
        ...sectionLines,
      );
      usedTokens += 14;
    }
  }

  const includedThreads: SelectedRecallDebug["includedThreads"] = [];
  if (scoredThreads.length > 0) {
    const sectionLines: string[] = [];
    for (const { item, score } of scoredThreads) {
      const line = `- [${item.urgency}] ${item.title}: ${item.summary}`;
      if (usedTokens + estimateTokens(line) + (sectionLines.length === 0 ? 5 : 0) > budget) break;
      sectionLines.push(line);
      usedTokens += estimateTokens(line);
      includedThreads.push({ id: item.id, score: Math.round(score), title: item.title });
    }
    if (sectionLines.length > 0) {
      lines.push("Open Threads:", ...sectionLines);
      usedTokens += 5;
    }
  }

  const includedRelations: SelectedRecallDebug["includedRelations"] = [];
  if (scoredRelations.length > 0) {
    const sectionLines: string[] = [];
    for (const { item, score } of scoredRelations) {
      const label = `${item.from} → ${item.to} (${item.stance})`;
      const line = `- ${label}: ${item.summary}`;
      if (usedTokens + estimateTokens(line) + (sectionLines.length === 0 ? 4 : 0) > budget) break;
      sectionLines.push(line);
      usedTokens += estimateTokens(line);
      includedRelations.push({ id: item.id, score: Math.round(score), label });
    }
    if (sectionLines.length > 0) {
      lines.push("Active Relations:", ...sectionLines);
      usedTokens += 4;
    }
  }

  const includedFacts: SelectedRecallDebug["includedFacts"] = [];
  if (scoredFacts.length > 0) {
    const sectionLines: string[] = [];
    for (const { item, score } of scoredFacts) {
      const line = `- [${item.category}] ${item.text}`;
      if (usedTokens + estimateTokens(line) + (sectionLines.length === 0 ? 5 : 0) > budget) break;
      sectionLines.push(line);
      usedTokens += estimateTokens(line);
      includedFacts.push({ id: item.id, score: Math.round(score), text: item.text });
    }
    if (sectionLines.length > 0) {
      lines.push("Relevant Facts:", ...sectionLines);
      usedTokens += 5;
    }
  }

  const debug: SelectedRecallDebug = {
    presentCast,
    includedFacts,
    includedThreads,
    includedSecrets,
    omittedSecretCount,
    includedRelations,
    includedAnchors,
  };

  if (lines.length === 0) {
    return { blockText: null, tokens: 0, debug };
  }

  const blockText = `<lumi_memory_context>\n${headerLine}\n${lines.join("\n")}\n</lumi_memory_context>`;
  return {
    blockText,
    tokens: estimateTokens(blockText),
    debug,
  };
}

/**
 * Two-Zone Cache-Native Prompt Compiler:
 * - Zone A (Prefix-Stable): Replaces covered chat-history turns in-place with
 *   byte-immutable Arcs and Chapters, preserving non-chat-history blocks untouched.
 * - Zone B (Late-Tail Dynamic): Injects scene-scoped facts, threads, relations,
 *   verbatim anchors, and epistemic-filtered secrets just before the last K turns,
 *   keeping the entire prefix (~85-95% of prompt tokens) KV-cached across turns.
 */
export function compilePrompt(input: PromptCompilerInput): CompiledPromptOutput {
  const { messages, timeline, settings } = input;
  const chronicleSig = chronicleSignatureFor(timeline);

  // Build ordered active Chronicle entries (Volumes > unconsolidated Arcs > unconsolidated Chapters)
  // plus sourceMessageId -> entry coverage set. Ordering by startMessageIndex/endMessageIndex guarantees
  // that even when the Lumiverse host clips older chat messages from `messages`, every sealed Volume,
  // Arc, and Chapter is still flushed in exact chronological position before the first surviving turn!
  type ChronicleSlot = {
    tier: "volume" | "arc" | "chapter";
    id: string;
    number: number;
    title: string;
    summary: string;
    content: string;
    label: string;
    startIdx: number;
    endIdx: number;
    tokens: number;
    emitted: boolean;
  };

  const activeVolumes = [...(timeline.volumes ?? [])].sort((a, b) => a.number - b.number);
  const activeArcs = timeline.arcs.filter((a) => !a.consolidatedIntoVolumeId).sort((a, b) => a.number - b.number);
  const activeChapters = timeline.chapters.filter((c) => !c.consolidatedIntoArcId).sort((a, b) => a.number - b.number);

  const coveredMessageIds = new Set<string>();
  const slots: ChronicleSlot[] = [];

  for (const vol of activeVolumes) {
    for (const id of vol.sourceMessageIds) coveredMessageIds.add(id);
    const content = renderVolumeBlock(vol, settings.chronicleBlockHeader);
    slots.push({
      tier: "volume",
      id: vol.id,
      number: vol.number,
      title: vol.title,
      summary: vol.summary,
      content,
      label: `LumiMemory — Volume ${vol.number}: ${vol.title}`,
      startIdx: vol.startMessageIndex,
      endIdx: vol.endMessageIndex,
      tokens: estimateTokens(content),
      emitted: false,
    });
  }

  for (const arc of activeArcs) {
    for (const id of arc.sourceMessageIds) coveredMessageIds.add(id);
    const content = renderArcBlock(arc, settings.chronicleBlockHeader);
    slots.push({
      tier: "arc",
      id: arc.id,
      number: arc.number,
      title: arc.title,
      summary: arc.summary,
      content,
      label: `LumiMemory — Arc ${arc.number}: ${arc.title}`,
      startIdx: arc.startMessageIndex,
      endIdx: arc.endMessageIndex,
      tokens: estimateTokens(content),
      emitted: false,
    });
  }

  for (const ch of activeChapters) {
    for (const id of ch.sourceMessageIds) coveredMessageIds.add(id);
    const content = renderChapterBlock(ch, settings.chronicleBlockHeader);
    slots.push({
      tier: "chapter",
      id: ch.id,
      number: ch.number,
      title: ch.title,
      summary: ch.deltaSummary,
      content,
      label: `LumiMemory — Chapter ${ch.number}: ${ch.title}`,
      startIdx: ch.startMessageIndex,
      endIdx: ch.endMessageIndex,
      tokens: estimateTokens(content),
      emitted: false,
    });
  }

  slots.sort((a, b) => a.startIdx - b.startIdx || a.endIdx - b.endIdx);

  // Zone A: Splice-in-place pass (handles both visible and host-clipped older turns!).
  const splicedMessages: LlmMessageDTO[] = [];
  const breakdown: InterceptorBreakdownEntryDTO[] = [];
  const splicedVolumes: PromptCompilationPreview["splicedVolumes"] = [];
  const splicedArcs: PromptCompilationPreview["splicedArcs"] = [];
  const splicedChapters: PromptCompilationPreview["splicedChapters"] = [];

  let rawHistoryTokens = 0;
  let compiledChronicleTokens = 0;
  let firstVerbatimIndex: number | null = null;
  let histEnd = -1;
  const verbatimHistoryIndices: number[] = [];

  const flushSlotsBefore = (insertPos: number, beforeChatIdx: number): void => {
    const toInsert: Array<{ msg: LlmMessageDTO; slot: ChronicleSlot }> = [];
    for (const slot of slots) {
      if (slot.emitted || slot.endIdx >= beforeChatIdx) continue;
      slot.emitted = true;
      compiledChronicleTokens += slot.tokens;
      const msg = {
        role: settings.chronicleRole,
        content: slot.content,
        __lumimemoryChronicle: slot.label,
      } as LlmMessageDTO;
      toInsert.push({ msg, slot });
      if (slot.tier === "volume") {
        splicedVolumes.push({ id: slot.id, number: slot.number, title: slot.title, summary: slot.summary, tokens: slot.tokens });
      } else if (slot.tier === "arc") {
        splicedArcs.push({ id: slot.id, number: slot.number, title: slot.title, summary: slot.summary, tokens: slot.tokens });
      } else {
        splicedChapters.push({ id: slot.id, number: slot.number, title: slot.title, summary: slot.summary, tokens: slot.tokens });
      }
    }
    if (toInsert.length === 0) return;
    // Shift existing breakdown/verbatim indices at or after insertPos if inserting mid-stream.
    for (const entry of breakdown) {
      if (entry.messageIndex >= insertPos) entry.messageIndex += toInsert.length;
    }
    if (firstVerbatimIndex !== null && firstVerbatimIndex >= insertPos) {
      firstVerbatimIndex += toInsert.length;
    }
    for (let i = 0; i < verbatimHistoryIndices.length; i += 1) {
      if (verbatimHistoryIndices[i] >= insertPos) verbatimHistoryIndices[i] += toInsert.length;
    }
    splicedMessages.splice(insertPos, 0, ...toInsert.map((item) => item.msg));
    for (let i = 0; i < toInsert.length; i += 1) {
      breakdown.push({ messageIndex: insertPos + i, name: toInsert[i].slot.label });
    }
  };

  let fallbackSeqIdx = 0;
  for (const msg of messages) {
    const isHistory = isChatHistoryMessage(msg);
    if (!isHistory) {
      splicedMessages.push(msg);
      continue;
    }
    rawHistoryTokens += estimateTokens(messageText(msg));
    const msgIdx = typeof msg.sourceIndexInChat === "number" ? msg.sourceIndexInChat : fallbackSeqIdx;
    fallbackSeqIdx = msgIdx + 1;

    flushSlotsBefore(splicedMessages.length, msgIdx);

    const srcId = msg.sourceMessageId;
    if (srcId && coveredMessageIds.has(srcId)) {
      histEnd = splicedMessages.length;
      continue;
    }

    const nextIdx = splicedMessages.length;
    splicedMessages.push(msg);
    if (firstVerbatimIndex === null) firstVerbatimIndex = nextIdx;
    verbatimHistoryIndices.push(nextIdx);
    histEnd = splicedMessages.length;
  }

  // Flush any remaining sealed entries (e.g., if host clipped ALL history or trailing entries).
  let leadingSysEnd = 0;
  while (
    leadingSysEnd < splicedMessages.length &&
    splicedMessages[leadingSysEnd].role === "system" &&
    !isChatHistoryMessage(splicedMessages[leadingSysEnd])
  ) {
    leadingSysEnd += 1;
  }
  flushSlotsBefore(histEnd < 0 ? leadingSysEnd : histEnd, Number.POSITIVE_INFINITY);

  // Also include rawTokens from host-clipped covered volumes/arcs/chapters so compression telemetry stays honest.
  if (rawHistoryTokens < compiledChronicleTokens) {
    const coveredRaw =
      activeVolumes.reduce((s, v) => s + v.rawTokens, 0) +
      activeArcs.reduce((s, a) => s + a.rawTokens, 0) +
      activeChapters.reduce((s, c) => s + c.rawTokens, 0);
    rawHistoryTokens = Math.max(rawHistoryTokens, coveredRaw);
  }

  // Recent verbatim messages used to drive dynamic scene/lexical scoring.
  const recentVerbatimMessages = verbatimHistoryIndices.slice(-4).map((idx) => splicedMessages[idx]);

  // Zone B: Build dynamic recall block.
  const dynamic = buildDynamicRecallBlock({
    timeline,
    settings,
    recentMessages: recentVerbatimMessages,
    externalPresentCast: input.externalPresentCast,
    queryVector: input.queryVector,
  });

  // Determine Zone B insertion index.
  let dynamicInsertIndex: number | null = null;
  if (dynamic.blockText) {
    if (settings.injectionPlacement === "system_top") {
      let idx = 0;
      while (idx < splicedMessages.length && splicedMessages[idx].role === "system" && !isChatHistoryMessage(splicedMessages[idx])) {
        idx += 1;
      }
      dynamicInsertIndex = idx;
    } else if (settings.injectionPlacement === "before_verbatim") {
      dynamicInsertIndex = firstVerbatimIndex ?? splicedMessages.length;
    } else {
      // Default: "late_tail" — right before the last K verbatim chat-history messages.
      if (verbatimHistoryIndices.length > 0) {
        const targetPos = Math.max(0, verbatimHistoryIndices.length - settings.lateTailDepth);
        dynamicInsertIndex = verbatimHistoryIndices[targetPos];
      } else {
        dynamicInsertIndex = splicedMessages.length;
      }
    }

    // Shift any breakdown entries at or after dynamicInsertIndex by +1.
    for (const entry of breakdown) {
      if (entry.messageIndex >= dynamicInsertIndex) {
        entry.messageIndex += 1;
      }
    }
    splicedMessages.splice(dynamicInsertIndex, 0, { role: "system", content: dynamic.blockText });
    breakdown.push({ messageIndex: dynamicInsertIndex, name: "LumiMemory — Active Story Memory" });
  }

  // Compute per-message hashes and exact common KV prefix against previous turn.
  const compiledMessageHashes: string[] = [];
  const compiledMessageTokens: number[] = [];
  let totalPromptChars = 0;
  for (const msg of splicedMessages) {
    const txt = messageText(msg);
    totalPromptChars += txt.length;
    compiledMessageHashes.push(stableHash(`${msg.role}|${msg.name ?? ""}|${txt}`));
    compiledMessageTokens.push(estimateTokens(txt));
  }

  // Prefix before Zone B (for single-turn cacheability estimate).
  const prefixBoundary = dynamicInsertIndex ?? splicedMessages.length;
  const prefixHash = stableHash(compiledMessageHashes.slice(0, prefixBoundary).join("|"));
  let prefixChars = 0;
  for (let i = 0; i < prefixBoundary; i += 1) {
    prefixChars += messageText(splicedMessages[i]).length;
  }

  // Exact prefix reuse compared to the previous turn's compiled message list.
  let exactCommonPrefixChars = 0;
  let exactCommonPrefixTokens = 0;
  let matchedCount = 0;
  const totalCompiledTokens = compiledMessageTokens.reduce((a, b) => a + b, 0);
  if (input.previousCompiledMessageHashes && input.previousCompiledMessageHashes.length > 0) {
    const limit = Math.min(input.previousCompiledMessageHashes.length, compiledMessageHashes.length);
    for (let i = 0; i < limit; i += 1) {
      if (input.previousCompiledMessageHashes[i] !== compiledMessageHashes[i]) break;
      matchedCount += 1;
      exactCommonPrefixChars += messageText(splicedMessages[i]).length;
      exactCommonPrefixTokens += compiledMessageTokens[i];
    }
  }
  const previousPrefixPreserved =
    typeof input.previousPrefixBoundary === "number" &&
    input.previousPrefixBoundary > 0 &&
    matchedCount >= input.previousPrefixBoundary;
  const exactCommonPrefixRatio =
    totalCompiledTokens > 0 ? Math.min(1, exactCommonPrefixTokens / totalCompiledTokens) : 0;

  const estimatedCacheRatio =
    totalPromptChars > 0 ? Math.min(1, prefixChars / totalPromptChars) : 0;

  const compressionRatio =
    rawHistoryTokens > 0
      ? Math.max(0, 1 - (compiledChronicleTokens + dynamic.tokens) / rawHistoryTokens)
      : 0;

  const preview: PromptCompilationPreview = {
    chatId: timeline.chatId,
    revision: timeline.revision,
    capturedAt: Date.now(),
    active: timeline.active && !timeline.paused,
    reason: !timeline.active
      ? "LumiMemory is inactive for this chat."
      : timeline.paused
        ? "LumiMemory is paused for this chat."
        : null,
    splicedVolumes,
    splicedArcs,
    splicedChapters,
    dynamicBlock: dynamic.blockText,
    dynamicTokens: dynamic.tokens,
    dynamicPlacement: settings.injectionPlacement,
    dynamicInsertIndex,
    rawHistoryTokens,
    compiledChronicleTokens,
    compressionRatio,
    prefixHash,
    estimatedCacheRatio,
    recallDebug: dynamic.debug,
  };

  return {
    messages: splicedMessages,
    breakdown,
    preview,
    chronicleSignature: chronicleSig,
    compiledMessageHashes,
    compiledMessageTokens,
    prefixBoundary,
    previousPrefixPreserved,
    exactCommonPrefixChars,
    exactCommonPrefixRatio,
    totalPromptChars,
  };
}
