import {
  SCHEMA_VERSION,
  type AnchorKind,
  type AnchorStatus,
  type CacheEventReason,
  type CacheStabilitySummary,
  type CacheTurnTelemetry,
  type ChatMessageLike,
  type EvidenceRef,
  type FactCategory,
  type FactStatus,
  type FalseBeliefEntry,
  type LedgerArchiveV1,
  type LedgerEvent,
  type LedgerFact,
  type LedgerRelation,
  type LedgerSecret,
  type LedgerThread,
  type LedgerTimelineV1,
  type LumiMemorySettings,
  type ManualItemKind,
  type ManualOverride,
  type ReducedLedgerState,
  type RelationStatus,
  type SceneSnapshot,
  type SecretStatus,
  type ThreadStatus,
  type ThreadUrgency,
  type VerbatimAnchor,
} from "./types";

export const DEFAULT_SETTINGS: LumiMemorySettings = {
  controllerConnectionId: null,
  controllerModel: "",
  controllerTemperature: 0.15,
  controllerTimeoutSeconds: 90,
  controllerRequestsPerMinute: 0,
  disableControllerReasoning: true,
  autoActivateNewChats: false,
  autoExtractEvents: true,
  autoSealChapters: true,
  autoConsolidateArcs: true,
  autoConsolidateVolumes: true,
  extractionBatchSize: 6,
  verbatimTailMessages: 8,
  minChapterMessages: 8,
  maxChapterMessages: 16,
  sealOnSceneShifts: true,
  chaptersPerArc: 5,
  arcsPerVolume: 4,
  chronicleRole: "system",
  injectionPlacement: "late_tail",
  lateTailDepth: 2,
  dynamicTokenBudget: 1400,
  maxFactsInRecall: 14,
  maxThreadsInRecall: 8,
  maxRelationsInRecall: 8,
  maxAnchorsInRecall: 10,
  epistemicStrictMode: true,
  embeddingsEnabled: true,
  decisionsEnabled: false,
  decisionConnectionId: null,
  decisionModel: "",
  decisionConfidenceFloor: 0.65,
  decisionSceneBreaks: true,
  decisionSkipFiller: true,
  chronicleBlockHeader: "[Chronicle Archive]",
  dynamicBlockHeader: "[Active Story Memory]",
};

export function stableHash(input: string): string {
  // Dual 32-bit FNV-1a mix for fast, deterministic, dependency-free fingerprinting.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const hex2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${hex1}${hex2}:${input.length}`;
}

export function messageContentHash(message: Pick<ChatMessageLike, "role" | "name" | "content">): string {
  const normalized = `${message.role}|${(message.name ?? "").trim()}|${message.content.trim()}`;
  return stableHash(normalized);
}

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/**
 * Strips redundant outer wrapping quotes from verbatim anchor quotes while
 * preserving internal dialogue quotation marks (e.g. `"A," he said. "B."`).
 */
export function cleanAnchorQuote(raw: string): string {
  let s = raw.trim();
  while (s.length >= 2) {
    const first = s[0];
    const last = s[s.length - 1];
    const isPair =
      (first === '"' && last === '"') ||
      (first === "\u201c" && last === "\u201d") ||
      (first === "'" && last === "'");
    if (!isPair) break;
    const inner = s.slice(1, -1).trim();
    if (!inner) break;

    let depth = 0;
    let wrapsWhole = true;
    for (let i = 0; i < s.length; i += 1) {
      const ch = s[i];
      if (first === last) {
        if (ch === first) depth = depth === 0 ? 1 : 0;
      } else {
        if (ch === first) depth += 1;
        else if (ch === last) depth = Math.max(0, depth - 1);
      }
      if (depth === 0 && i < s.length - 1) {
        wrapsWhole = false;
        break;
      }
    }

    if (!wrapsWhole) {
      if (
        (s.startsWith('""') && s.endsWith('""')) ||
        (s.startsWith("\u201c\u201c") && s.endsWith("\u201d\u201d"))
      ) {
        s = s.slice(1, -1).trim();
        continue;
      }
      break;
    }
    s = inner;
  }
  return s;
}

export function formatAnchorQuote(raw: string): string {
  const cleaned = cleanAnchorQuote(raw);
  if (!cleaned) return "";
  const alreadyQuoted =
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("\u201c") && cleaned.endsWith("\u201d"));
  return alreadyQuoted ? cleaned : `"${cleaned}"`;
}

export function normalizeNameKey(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

export function sortMessages<T extends ChatMessageLike>(messages: readonly T[]): T[] {
  return [...messages].sort((a, b) => {
    const idxA = a.index_in_chat ?? 0;
    const idxB = b.index_in_chat ?? 0;
    if (idxA !== idxB) return idxA - idxB;
    return a.id.localeCompare(b.id);
  });
}

export function selectTranscriptMessages<T extends ChatMessageLike>(messages: readonly T[]): T[] {
  return sortMessages(messages).filter(
    (msg) => (msg.role === "user" || msg.role === "assistant") && msg.content.trim().length > 0 && !msg.is_hidden,
  );
}

export function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function normalizeSettings(input: unknown): LumiMemorySettings {
  const raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const minChapter = Math.round(clampNumber(raw.minChapterMessages, DEFAULT_SETTINGS.minChapterMessages, 4, 80));
  const maxChapter = Math.max(
    minChapter,
    Math.round(clampNumber(raw.maxChapterMessages, DEFAULT_SETTINGS.maxChapterMessages, 4, 120)),
  );
  const placement =
    raw.injectionPlacement === "late_tail" ||
    raw.injectionPlacement === "before_verbatim" ||
    raw.injectionPlacement === "system_top"
      ? raw.injectionPlacement
      : DEFAULT_SETTINGS.injectionPlacement;

  return {
    controllerConnectionId:
      typeof raw.controllerConnectionId === "string" && raw.controllerConnectionId.trim()
        ? raw.controllerConnectionId.trim()
        : null,
    controllerModel: typeof raw.controllerModel === "string" ? raw.controllerModel.trim() : "",
    controllerTemperature: clampNumber(raw.controllerTemperature, DEFAULT_SETTINGS.controllerTemperature, 0, 1.5),
    controllerTimeoutSeconds: Math.round(clampNumber(raw.controllerTimeoutSeconds, DEFAULT_SETTINGS.controllerTimeoutSeconds, 15, 300)),
    controllerRequestsPerMinute: Math.round(clampNumber(raw.controllerRequestsPerMinute, DEFAULT_SETTINGS.controllerRequestsPerMinute, 0, 120)),
    disableControllerReasoning:
      typeof raw.disableControllerReasoning === "boolean"
        ? raw.disableControllerReasoning
        : DEFAULT_SETTINGS.disableControllerReasoning,
    autoActivateNewChats:
      typeof raw.autoActivateNewChats === "boolean" ? raw.autoActivateNewChats : DEFAULT_SETTINGS.autoActivateNewChats,
    autoExtractEvents:
      typeof raw.autoExtractEvents === "boolean" ? raw.autoExtractEvents : DEFAULT_SETTINGS.autoExtractEvents,
    autoSealChapters:
      typeof raw.autoSealChapters === "boolean" ? raw.autoSealChapters : DEFAULT_SETTINGS.autoSealChapters,
    autoConsolidateArcs:
      typeof raw.autoConsolidateArcs === "boolean" ? raw.autoConsolidateArcs : DEFAULT_SETTINGS.autoConsolidateArcs,
    autoConsolidateVolumes:
      typeof raw.autoConsolidateVolumes === "boolean"
        ? raw.autoConsolidateVolumes
        : DEFAULT_SETTINGS.autoConsolidateVolumes,
    extractionBatchSize: Math.round(clampNumber(raw.extractionBatchSize, DEFAULT_SETTINGS.extractionBatchSize, 2, 20)),
    verbatimTailMessages: Math.round(clampNumber(raw.verbatimTailMessages, DEFAULT_SETTINGS.verbatimTailMessages, 2, 80)),
    minChapterMessages: minChapter,
    maxChapterMessages: maxChapter,
    sealOnSceneShifts:
      typeof raw.sealOnSceneShifts === "boolean" ? raw.sealOnSceneShifts : DEFAULT_SETTINGS.sealOnSceneShifts,
    chaptersPerArc: Math.round(clampNumber(raw.chaptersPerArc, DEFAULT_SETTINGS.chaptersPerArc, 2, 16)),
    arcsPerVolume: Math.round(clampNumber(raw.arcsPerVolume, DEFAULT_SETTINGS.arcsPerVolume, 2, 12)),
    chronicleRole:
      raw.chronicleRole === "system" || raw.chronicleRole === "assistant" || raw.chronicleRole === "user"
        ? raw.chronicleRole
        : DEFAULT_SETTINGS.chronicleRole,
    injectionPlacement: placement,
    lateTailDepth: Math.round(clampNumber(raw.lateTailDepth, DEFAULT_SETTINGS.lateTailDepth, 1, 10)),
    dynamicTokenBudget: Math.round(clampNumber(raw.dynamicTokenBudget, DEFAULT_SETTINGS.dynamicTokenBudget, 300, 8000)),
    maxFactsInRecall: Math.round(clampNumber(raw.maxFactsInRecall, DEFAULT_SETTINGS.maxFactsInRecall, 2, 50)),
    maxThreadsInRecall: Math.round(clampNumber(raw.maxThreadsInRecall, DEFAULT_SETTINGS.maxThreadsInRecall, 1, 30)),
    maxRelationsInRecall: Math.round(clampNumber(raw.maxRelationsInRecall, DEFAULT_SETTINGS.maxRelationsInRecall, 1, 30)),
    maxAnchorsInRecall: Math.round(clampNumber(raw.maxAnchorsInRecall, DEFAULT_SETTINGS.maxAnchorsInRecall, 1, 30)),
    epistemicStrictMode:
      typeof raw.epistemicStrictMode === "boolean" ? raw.epistemicStrictMode : DEFAULT_SETTINGS.epistemicStrictMode,
    embeddingsEnabled:
      typeof raw.embeddingsEnabled === "boolean" ? raw.embeddingsEnabled : DEFAULT_SETTINGS.embeddingsEnabled,
    decisionsEnabled:
      typeof raw.decisionsEnabled === "boolean" ? raw.decisionsEnabled : DEFAULT_SETTINGS.decisionsEnabled,
    decisionConnectionId:
      typeof raw.decisionConnectionId === "string" && raw.decisionConnectionId.trim()
        ? raw.decisionConnectionId.trim()
        : null,
    decisionModel: typeof raw.decisionModel === "string" ? raw.decisionModel.trim() : "",
    decisionConfidenceFloor: clampNumber(raw.decisionConfidenceFloor, DEFAULT_SETTINGS.decisionConfidenceFloor, 0.5, 0.95),
    decisionSceneBreaks:
      typeof raw.decisionSceneBreaks === "boolean" ? raw.decisionSceneBreaks : DEFAULT_SETTINGS.decisionSceneBreaks,
    decisionSkipFiller:
      typeof raw.decisionSkipFiller === "boolean" ? raw.decisionSkipFiller : DEFAULT_SETTINGS.decisionSkipFiller,
    chronicleBlockHeader:
      typeof raw.chronicleBlockHeader === "string" && raw.chronicleBlockHeader.trim()
        ? raw.chronicleBlockHeader.trim()
        : DEFAULT_SETTINGS.chronicleBlockHeader,
    dynamicBlockHeader:
      typeof raw.dynamicBlockHeader === "string" && raw.dynamicBlockHeader.trim()
        ? raw.dynamicBlockHeader.trim()
        : DEFAULT_SETTINGS.dynamicBlockHeader,
  };
}

export function createEmptyScene(): SceneSnapshot {
  return {
    location: "",
    timeCue: "",
    presentCast: [],
    mood: "",
    updatedAt: 0,
    sourceMessageId: null,
    sourceMessageIndex: -1,
  };
}

export function createEmptyReducedState(): ReducedLedgerState {
  return {
    facts: {},
    threads: {},
    secrets: {},
    relations: {},
    anchors: {},
    scene: createEmptyScene(),
    invalidatedEventCount: 0,
    activeEventCount: 0,
  };
}

export function createEmptyCacheSummary(): CacheStabilitySummary {
  return {
    totalTurns: 0,
    cacheHits: 0,
    hitRate: 0,
    lastPrefixHash: null,
    lastChronicleSignature: null,
    lastTurn: null,
    recentTurns: [],
  };
}

export function createTimeline(chatId: string): LedgerTimelineV1 {
  const now = Date.now();
  return {
    schemaVersion: SCHEMA_VERSION,
    chatId,
    active: false,
    paused: false,
    revision: 0,
    updateMode: "immediate",
    updateLagTurns: 0,
    events: [],
    manualOverrides: [],
    analyzedMessageHashes: {},
    chapters: [],
    arcs: [],
    volumes: [],
    embeddings: {},
    reduced: createEmptyReducedState(),
    cache: createEmptyCacheSummary(),
    health: "inactive",
    error: null,
    pendingMessageCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeTimeline(input: unknown, chatId: string): LedgerTimelineV1 {
  const base = createTimeline(chatId);
  if (!input || typeof input !== "object" || Array.isArray(input)) return base;
  const raw = input as Record<string, unknown>;
  const timeline: LedgerTimelineV1 = {
    ...base,
    chatId,
    active: Boolean(raw.active),
    paused: Boolean(raw.paused),
    revision: typeof raw.revision === "number" && Number.isFinite(raw.revision) ? Math.max(0, Math.floor(raw.revision)) : 0,
    updateMode:
      raw.updateMode === "immediate" ||
      raw.updateMode === "lagged" ||
      raw.updateMode === "windowed" ||
      raw.updateMode === "manual"
        ? raw.updateMode
        : "immediate",
    updateLagTurns:
      typeof raw.updateLagTurns === "number" && Number.isFinite(raw.updateLagTurns)
        ? Math.max(0, Math.floor(raw.updateLagTurns))
        : 0,
    events: Array.isArray(raw.events) ? (raw.events as LedgerEvent[]) : [],
    manualOverrides: Array.isArray(raw.manualOverrides) ? (raw.manualOverrides as ManualOverride[]) : [],
    analyzedMessageHashes:
      raw.analyzedMessageHashes && typeof raw.analyzedMessageHashes === "object" && !Array.isArray(raw.analyzedMessageHashes)
        ? { ...(raw.analyzedMessageHashes as Record<string, string>) }
        : {},
    chapters: Array.isArray(raw.chapters) ? (raw.chapters as LedgerTimelineV1["chapters"]) : [],
    arcs: Array.isArray(raw.arcs)
      ? (raw.arcs as LedgerTimelineV1["arcs"]).map((arc) => ({
          ...arc,
          consolidatedIntoVolumeId: arc.consolidatedIntoVolumeId ?? null,
        }))
      : [],
    volumes: Array.isArray(raw.volumes) ? (raw.volumes as LedgerTimelineV1["volumes"]) : [],
    embeddings:
      raw.embeddings && typeof raw.embeddings === "object" && !Array.isArray(raw.embeddings)
        ? { ...(raw.embeddings as LedgerTimelineV1["embeddings"]) }
        : {},
    cache:
      raw.cache && typeof raw.cache === "object" && !Array.isArray(raw.cache)
        ? { ...createEmptyCacheSummary(), ...(raw.cache as Partial<CacheStabilitySummary>) }
        : createEmptyCacheSummary(),
    health:
      raw.health === "inactive" ||
      raw.health === "ready" ||
      raw.health === "working" ||
      raw.health === "waiting" ||
      raw.health === "paused" ||
      raw.health === "error"
        ? raw.health
        : raw.active
          ? raw.paused
            ? "paused"
            : "ready"
          : "inactive",
    error: typeof raw.error === "string" ? raw.error : null,
    pendingMessageCount:
      typeof raw.pendingMessageCount === "number" && Number.isFinite(raw.pendingMessageCount)
        ? Math.max(0, Math.floor(raw.pendingMessageCount))
        : 0,
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : base.createdAt,
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : base.updatedAt,
  };
  timeline.reduced = reduceLedger(timeline);
  return timeline;
}

function asStr(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function asStrArr(value: unknown): string[] {
  return Array.isArray(value) ? uniqueStrings(value.filter((v): v is string => typeof v === "string")) : [];
}

function asFalseBeliefs(value: unknown): FalseBeliefEntry[] {
  if (!Array.isArray(value)) return [];
  const out: FalseBeliefEntry[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const actor = asStr(obj.actor);
    const belief = asStr(obj.belief);
    if (!actor || !belief) continue;
    const key = `${normalizeNameKey(actor)}::${belief.toLocaleLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ actor, belief });
  }
  return out;
}

function validFactCategory(value: unknown): FactCategory {
  if (
    value === "world" ||
    value === "character" ||
    value === "event" ||
    value === "object" ||
    value === "location" ||
    value === "rule"
  ) {
    return value;
  }
  return "event";
}

function validUrgency(value: unknown): ThreadUrgency {
  return value === "low" || value === "medium" || value === "high" ? value : "medium";
}

function validAnchorKind(value: unknown): AnchorKind {
  if (
    value === "vow" ||
    value === "nickname" ||
    value === "injury" ||
    value === "item" ||
    value === "hook" ||
    value === "quote"
  ) {
    return value;
  }
  return "quote";
}

function cloneEvidence(ref: EvidenceRef | null | undefined): EvidenceRef | null {
  if (!ref) return null;
  return {
    messageId: ref.messageId,
    messageIndex: ref.messageIndex,
    contentHash: ref.contentHash,
    excerpt: ref.excerpt,
  };
}

/**
 * Pure deterministic reducer: state = reduce(validEvents, manualOverrides).
 * If `activeHashes` is provided, only events whose originating message still exists
 * with an identical contentHash are replayed — giving exact swipe/edit/branch rollback.
 */
export function reduceLedger(
  timeline: Pick<LedgerTimelineV1, "events" | "manualOverrides">,
  activeHashes?: ReadonlyMap<string, string>,
): ReducedLedgerState {
  const state = createEmptyReducedState();

  const sortedEvents = [...timeline.events].sort((a, b) => {
    const idxDiff = a.evidence.messageIndex - b.evidence.messageIndex;
    if (idxDiff !== 0) return idxDiff;
    if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
    return a.id.localeCompare(b.id);
  });

  for (const event of sortedEvents) {
    if (activeHashes) {
      const currentHash = activeHashes.get(event.evidence.messageId);
      if (!currentHash || currentHash !== event.evidence.contentHash) {
        state.invalidatedEventCount += 1;
        continue;
      }
    }
    state.activeEventCount += 1;
    applyEventToState(state, event);
  }

  const sortedOverrides = [...timeline.manualOverrides].sort((a, b) => a.updatedAt - b.updatedAt);
  for (const override of sortedOverrides) {
    applyManualOverride(state, override);
  }

  return state;
}

function applyEventToState(state: ReducedLedgerState, event: LedgerEvent): void {
  const p = event.payload;
  const ev = cloneEvidence(event.evidence);
  const ts = event.timestamp;

  switch (event.kind) {
    case "add_fact": {
      const id = asStr(p.id) || event.targetId || `fact:${event.id}`;
      const text = asStr(p.text);
      if (!text) return;
      state.facts[id] = {
        id,
        text,
        category: validFactCategory(p.category),
        entities: asStrArr(p.entities),
        status: "active",
        supersededBy: null,
        confidence: clampNumber(p.confidence, 0.85, 0, 1),
        pinned: false,
        locked: false,
        manual: false,
        evidence: ev,
        createdAt: ts,
        updatedAt: ts,
      };
      return;
    }
    case "supersede_fact": {
      const oldId = event.targetId ?? asStr(p.targetId);
      const newText = asStr(p.text);
      const newId = asStr(p.newId) || `fact:${event.id}`;
      const existing = oldId ? state.facts[oldId] : undefined;
      if (existing && !existing.locked) {
        existing.status = "superseded";
        existing.supersededBy = newText ? newId : null;
        existing.updatedAt = ts;
      }
      if (newText) {
        state.facts[newId] = {
          id: newId,
          text: newText,
          category: validFactCategory(p.category ?? existing?.category),
          entities: asStrArr(p.entities).length > 0 ? asStrArr(p.entities) : [...(existing?.entities ?? [])],
          status: "active",
          supersededBy: null,
          confidence: clampNumber(p.confidence, existing?.confidence ?? 0.85, 0, 1),
          pinned: existing?.pinned ?? false,
          locked: false,
          manual: false,
          evidence: ev,
          createdAt: ts,
          updatedAt: ts,
        };
      }
      return;
    }
    case "retract_fact": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.facts[targetId] : undefined;
      if (existing && !existing.locked) {
        existing.status = "retracted";
        existing.updatedAt = ts;
      }
      return;
    }
    case "open_thread": {
      const id = asStr(p.id) || event.targetId || `thread:${event.id}`;
      const title = asStr(p.title);
      const summary = asStr(p.summary) || title;
      if (!title && !summary) return;
      state.threads[id] = {
        id,
        title: title || summary.slice(0, 64),
        summary,
        entities: asStrArr(p.entities),
        status: "open",
        urgency: validUrgency(p.urgency),
        pinned: false,
        locked: false,
        manual: false,
        evidence: ev,
        createdAt: ts,
        updatedAt: ts,
      };
      return;
    }
    case "update_thread": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.threads[targetId] : undefined;
      if (!existing || existing.locked) return;
      const nextTitle = asStr(p.title);
      const nextSummary = asStr(p.summary);
      if (nextTitle) existing.title = nextTitle;
      if (nextSummary) existing.summary = nextSummary;
      const ents = asStrArr(p.entities);
      if (ents.length > 0) existing.entities = uniqueStrings([...existing.entities, ...ents]);
      if (p.urgency !== undefined) existing.urgency = validUrgency(p.urgency);
      existing.evidence = ev;
      existing.updatedAt = ts;
      return;
    }
    case "resolve_thread":
    case "abandon_thread": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.threads[targetId] : undefined;
      if (!existing || existing.locked) return;
      existing.status = event.kind === "resolve_thread" ? "resolved" : "abandoned";
      const note = asStr(p.summary);
      if (note) existing.summary = note;
      existing.evidence = ev;
      existing.updatedAt = ts;
      return;
    }
    case "set_secret": {
      const id = event.targetId ?? (asStr(p.id) || `secret:${event.id}`);
      const existing = state.secrets[id];
      if (existing?.locked) return;
      const summary = asStr(p.summary) || existing?.summary || "";
      if (!summary) return;
      const knownBy = uniqueStrings([...(existing?.knownBy ?? []), ...asStrArr(p.knownBy)]);
      const knownKeys = new Set(knownBy.map(normalizeNameKey));
      const concealedFrom = uniqueStrings([...(existing?.concealedFrom ?? []), ...asStrArr(p.concealedFrom)]).filter(
        (name) => !knownKeys.has(normalizeNameKey(name)),
      );
      const falseBeliefs = [
        ...(existing?.falseBeliefs ?? []).filter((fb) => !knownKeys.has(normalizeNameKey(fb.actor))),
        ...asFalseBeliefs(p.falseBeliefs),
      ];
      state.secrets[id] = {
        id,
        summary,
        entities: uniqueStrings([...(existing?.entities ?? []), ...asStrArr(p.entities), ...knownBy, ...concealedFrom]),
        knownBy,
        concealedFrom,
        falseBeliefs,
        status: existing?.status === "revealed" ? "revealed" : "active",
        pinned: existing?.pinned ?? false,
        locked: false,
        manual: false,
        evidence: ev,
        createdAt: existing?.createdAt ?? ts,
        updatedAt: ts,
      };
      return;
    }
    case "reveal_secret": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.secrets[targetId] : undefined;
      if (!existing || existing.locked) return;
      const newlyInformed = asStrArr(p.revealedTo ?? p.knownBy);
      const revealedAll = Boolean(p.revealedToAll);
      if (newlyInformed.length > 0) {
        existing.knownBy = uniqueStrings([...existing.knownBy, ...newlyInformed]);
        const knownKeys = new Set(existing.knownBy.map(normalizeNameKey));
        existing.concealedFrom = existing.concealedFrom.filter((name) => !knownKeys.has(normalizeNameKey(name)));
        existing.falseBeliefs = existing.falseBeliefs.filter((fb) => !knownKeys.has(normalizeNameKey(fb.actor)));
      }
      if (revealedAll || (existing.concealedFrom.length === 0 && newlyInformed.length > 0 && Boolean(p.markRevealed))) {
        existing.status = "revealed";
        existing.concealedFrom = [];
        existing.falseBeliefs = [];
      }
      existing.evidence = ev;
      existing.updatedAt = ts;
      return;
    }
    case "set_relation": {
      const from = asStr(p.from);
      const to = asStr(p.to);
      if (!from || !to) return;
      const canonicalId = event.targetId ?? (asStr(p.id) || `rel:${normalizeNameKey(from)}->${normalizeNameKey(to)}`);
      const existing = state.relations[canonicalId];
      if (existing?.locked) return;
      const stance = asStr(p.stance) || existing?.stance || "neutral";
      const summary = asStr(p.summary) || existing?.summary || stance;
      state.relations[canonicalId] = {
        id: canonicalId,
        from,
        to,
        stance,
        summary,
        status: p.status === "ended" ? "ended" : "active",
        pinned: existing?.pinned ?? false,
        locked: false,
        manual: false,
        evidence: ev,
        createdAt: existing?.createdAt ?? ts,
        updatedAt: ts,
      };
      return;
    }
    case "add_anchor": {
      const id = asStr(p.id) || event.targetId || `anchor:${event.id}`;
      const quote = cleanAnchorQuote(asStr(p.quote));
      if (!quote) return;
      state.anchors[id] = {
        id,
        kind: validAnchorKind(p.kind),
        quote,
        note: asStr(p.note),
        entities: asStrArr(p.entities),
        status: "active",
        pinned: false,
        locked: false,
        manual: false,
        evidence: ev,
        createdAt: ts,
        updatedAt: ts,
      };
      return;
    }
    case "resolve_anchor": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.anchors[targetId] : undefined;
      if (!existing || existing.locked) return;
      existing.status = "resolved";
      existing.updatedAt = ts;
      return;
    }
    case "scene_shift": {
      const location = asStr(p.location);
      const timeCue = asStr(p.timeCue);
      const presentCast = asStrArr(p.presentCast);
      const mood = asStr(p.mood);
      if (location) state.scene.location = location;
      if (timeCue) state.scene.timeCue = timeCue;
      if (presentCast.length > 0) state.scene.presentCast = presentCast;
      if (mood) state.scene.mood = mood;
      state.scene.updatedAt = ts;
      state.scene.sourceMessageId = event.evidence.messageId;
      state.scene.sourceMessageIndex = event.evidence.messageIndex;
      return;
    }
  }
}

function applyManualOverride(state: ReducedLedgerState, override: ManualOverride): void {
  const { itemKind, itemId, op, data, updatedAt } = override;
  if (itemKind === "fact") {
    if (op === "delete") {
      delete state.facts[itemId];
      return;
    }
    const existing = state.facts[itemId];
    const next: LedgerFact = existing
      ? { ...existing }
      : {
          id: itemId,
          text: "",
          category: "world",
          entities: [],
          status: "active",
          supersededBy: null,
          confidence: 1,
          pinned: false,
          locked: true,
          manual: true,
          evidence: null,
          createdAt: updatedAt,
          updatedAt,
        };
    if (typeof data.text === "string" && data.text.trim()) next.text = data.text.trim();
    if (data.category !== undefined) next.category = validFactCategory(data.category);
    if (Array.isArray(data.entities)) next.entities = asStrArr(data.entities);
    if (data.status === "active" || data.status === "superseded" || data.status === "retracted") {
      next.status = data.status as FactStatus;
    }
    if (typeof data.pinned === "boolean") next.pinned = data.pinned;
    if (typeof data.locked === "boolean") next.locked = data.locked;
    if (op === "upsert") next.manual = true;
    next.updatedAt = updatedAt;
    if (next.text) state.facts[itemId] = next;
    return;
  }

  if (itemKind === "thread") {
    if (op === "delete") {
      delete state.threads[itemId];
      return;
    }
    const existing = state.threads[itemId];
    const next: LedgerThread = existing
      ? { ...existing }
      : {
          id: itemId,
          title: "",
          summary: "",
          entities: [],
          status: "open",
          urgency: "medium",
          pinned: false,
          locked: true,
          manual: true,
          evidence: null,
          createdAt: updatedAt,
          updatedAt,
        };
    if (typeof data.title === "string" && data.title.trim()) next.title = data.title.trim();
    if (typeof data.summary === "string" && data.summary.trim()) next.summary = data.summary.trim();
    if (Array.isArray(data.entities)) next.entities = asStrArr(data.entities);
    if (data.status === "open" || data.status === "resolved" || data.status === "abandoned") {
      next.status = data.status as ThreadStatus;
    }
    if (data.urgency !== undefined) next.urgency = validUrgency(data.urgency);
    if (typeof data.pinned === "boolean") next.pinned = data.pinned;
    if (typeof data.locked === "boolean") next.locked = data.locked;
    if (op === "upsert") next.manual = true;
    next.updatedAt = updatedAt;
    if (next.title || next.summary) state.threads[itemId] = next;
    return;
  }

  if (itemKind === "secret") {
    if (op === "delete") {
      delete state.secrets[itemId];
      return;
    }
    const existing = state.secrets[itemId];
    const next: LedgerSecret = existing
      ? { ...existing }
      : {
          id: itemId,
          summary: "",
          entities: [],
          knownBy: [],
          concealedFrom: [],
          falseBeliefs: [],
          status: "active",
          pinned: false,
          locked: true,
          manual: true,
          evidence: null,
          createdAt: updatedAt,
          updatedAt,
        };
    if (typeof data.summary === "string" && data.summary.trim()) next.summary = data.summary.trim();
    if (Array.isArray(data.entities)) next.entities = asStrArr(data.entities);
    if (Array.isArray(data.knownBy)) next.knownBy = asStrArr(data.knownBy);
    if (Array.isArray(data.concealedFrom)) next.concealedFrom = asStrArr(data.concealedFrom);
    if (Array.isArray(data.falseBeliefs)) next.falseBeliefs = asFalseBeliefs(data.falseBeliefs);
    if (data.status === "active" || data.status === "revealed" || data.status === "obsolete") {
      next.status = data.status as SecretStatus;
    }
    if (typeof data.pinned === "boolean") next.pinned = data.pinned;
    if (typeof data.locked === "boolean") next.locked = data.locked;
    if (op === "upsert") next.manual = true;
    next.updatedAt = updatedAt;
    if (next.summary) state.secrets[itemId] = next;
    return;
  }

  if (itemKind === "relation") {
    if (op === "delete") {
      delete state.relations[itemId];
      return;
    }
    const existing = state.relations[itemId];
    const next: LedgerRelation = existing
      ? { ...existing }
      : {
          id: itemId,
          from: "",
          to: "",
          stance: "neutral",
          summary: "",
          status: "active",
          pinned: false,
          locked: true,
          manual: true,
          evidence: null,
          createdAt: updatedAt,
          updatedAt,
        };
    if (typeof data.from === "string" && data.from.trim()) next.from = data.from.trim();
    if (typeof data.to === "string" && data.to.trim()) next.to = data.to.trim();
    if (typeof data.stance === "string" && data.stance.trim()) next.stance = data.stance.trim();
    if (typeof data.summary === "string" && data.summary.trim()) next.summary = data.summary.trim();
    if (data.status === "active" || data.status === "ended") next.status = data.status as RelationStatus;
    if (typeof data.pinned === "boolean") next.pinned = data.pinned;
    if (typeof data.locked === "boolean") next.locked = data.locked;
    if (op === "upsert") next.manual = true;
    next.updatedAt = updatedAt;
    if (next.from && next.to) state.relations[itemId] = next;
    return;
  }

  if (itemKind === "anchor") {
    if (op === "delete") {
      delete state.anchors[itemId];
      return;
    }
    const existing = state.anchors[itemId];
    const next: VerbatimAnchor = existing
      ? { ...existing }
      : {
          id: itemId,
          kind: "quote",
          quote: "",
          note: "",
          entities: [],
          status: "active",
          pinned: true,
          locked: true,
          manual: true,
          evidence: null,
          createdAt: updatedAt,
          updatedAt,
        };
    if (data.kind !== undefined) next.kind = validAnchorKind(data.kind);
    if (typeof data.quote === "string" && data.quote.trim()) next.quote = data.quote.trim();
    if (typeof data.note === "string") next.note = data.note.trim();
    if (Array.isArray(data.entities)) next.entities = asStrArr(data.entities);
    if (data.status === "active" || data.status === "resolved") next.status = data.status as AnchorStatus;
    if (typeof data.pinned === "boolean") next.pinned = data.pinned;
    if (typeof data.locked === "boolean") next.locked = data.locked;
    if (op === "upsert") next.manual = true;
    next.updatedAt = updatedAt;
    if (next.quote) state.anchors[itemId] = next;
  }
}

export interface ReconcileTranscriptReport {
  invalidatedEventIds: string[];
  invalidatedChapterIds: string[];
  invalidatedArcIds: string[];
  pendingMessages: ChatMessageLike[];
  firstDivergenceIndex: number | null;
}

/**
 * Hash-pinned provenance reconciliation:
 * Compares the live chat transcript against stored event fingerprints, chapter fingerprints,
 * and analyzed hashes. Any swipe, edit, deletion, or branch rollback cleanly prunes
 * downstream invalidated events, chapters, and dependent arcs — leaving zero ghost facts.
 */
export function reconcileTimelineWithTranscript(
  timeline: LedgerTimelineV1,
  rawMessages: readonly ChatMessageLike[],
): ReconcileTranscriptReport {
  const transcript = selectTranscriptMessages(rawMessages);
  const activeHashes = new Map<string, string>();
  const activeIndices = new Map<string, number>();
  for (const msg of transcript) {
    activeHashes.set(msg.id, messageContentHash(msg));
    activeIndices.set(msg.id, msg.index_in_chat ?? 0);
  }

  let firstDivergenceIndex: number | null = null;
  for (const [msgId, oldHash] of Object.entries(timeline.analyzedMessageHashes)) {
    const liveHash = activeHashes.get(msgId);
    if (!liveHash || liveHash !== oldHash) {
      const idx = activeIndices.get(msgId);
      if (idx !== undefined && (firstDivergenceIndex === null || idx < firstDivergenceIndex)) {
        firstDivergenceIndex = idx;
      }
      delete timeline.analyzedMessageHashes[msgId];
    }
  }

  // Prune events whose source message was edited, swiped, or deleted.
  const invalidatedEventIds: string[] = [];
  timeline.events = timeline.events.filter((ev) => {
    const liveHash = activeHashes.get(ev.evidence.messageId);
    const matches = liveHash !== undefined && liveHash === ev.evidence.contentHash;
    if (!matches) {
      invalidatedEventIds.push(ev.id);
      if (firstDivergenceIndex === null || ev.evidence.messageIndex < firstDivergenceIndex) {
        firstDivergenceIndex = ev.evidence.messageIndex;
      }
      return false;
    }
    // Keep messageIndex synchronized if earlier messages were deleted.
    const liveIndex = activeIndices.get(ev.evidence.messageId);
    if (liveIndex !== undefined) ev.evidence.messageIndex = liveIndex;
    return true;
  });

  // Prune unlocked chapters whose source messages changed or disappeared.
  const invalidatedChapterIds: string[] = [];
  const invalidatedChapterSet = new Set<string>();
  timeline.chapters = timeline.chapters.filter((chapter) => {
    if (chapter.locked) return true;
    const intact = chapter.sourceMessageIds.every((id) => {
      const liveHash = activeHashes.get(id);
      const expected = chapter.sourceFingerprints[id];
      return liveHash !== undefined && expected !== undefined && liveHash === expected;
    });
    if (!intact) {
      invalidatedChapterIds.push(chapter.id);
      invalidatedChapterSet.add(chapter.id);
      return false;
    }
    return true;
  });

  // If any chapter inside an unlocked arc was invalidated, unpack/invalidate that arc (and dependent unlocked volumes).
  const invalidatedArcIds: string[] = [];
  if (invalidatedChapterSet.size > 0) {
    const invalidatedArcSet = new Set<string>();
    timeline.arcs = timeline.arcs.filter((arc) => {
      if (arc.locked) return true;
      const broken = arc.chapterIds.some((cid) => invalidatedChapterSet.has(cid));
      if (broken) {
        invalidatedArcIds.push(arc.id);
        invalidatedArcSet.add(arc.id);
        return false;
      }
      return true;
    });
    if (invalidatedArcSet.size > 0) {
      timeline.volumes = timeline.volumes.filter((vol) => vol.locked || !vol.arcIds.some((aid) => invalidatedArcSet.has(aid)));
      const survivingVolIds = new Set(timeline.volumes.map((v) => v.id));
      for (const arc of timeline.arcs) {
        if (arc.consolidatedIntoVolumeId && !survivingVolIds.has(arc.consolidatedIntoVolumeId)) {
          arc.consolidatedIntoVolumeId = null;
        }
      }
    }
    // Unmark surviving chapters whose parent arc was removed so they remain active chapters.
    const survivingArcIds = new Set(timeline.arcs.map((a) => a.id));
    for (const chapter of timeline.chapters) {
      if (chapter.consolidatedIntoArcId && !survivingArcIds.has(chapter.consolidatedIntoArcId)) {
        chapter.consolidatedIntoArcId = null;
      }
    }
  }

  // Recompute reduced state deterministically from surviving events + manual overrides.
  timeline.reduced = reduceLedger(timeline, activeHashes);

  const pendingMessages = transcript.filter((msg) => timeline.analyzedMessageHashes[msg.id] !== activeHashes.get(msg.id));
  timeline.pendingMessageCount = pendingMessages.length;

  if (invalidatedEventIds.length > 0 || invalidatedChapterIds.length > 0 || invalidatedArcIds.length > 0) {
    timeline.revision += 1;
    timeline.updatedAt = Date.now();
  }

  return {
    invalidatedEventIds,
    invalidatedChapterIds,
    invalidatedArcIds,
    pendingMessages,
    firstDivergenceIndex,
  };
}

export function recordManualOverride(
  timeline: LedgerTimelineV1,
  itemKind: ManualItemKind,
  itemId: string,
  op: "upsert" | "patch" | "delete",
  data: Record<string, unknown>,
): void {
  const now = Date.now();
  const existingIdx = timeline.manualOverrides.findIndex(
    (entry) => entry.itemKind === itemKind && entry.itemId === itemId,
  );
  if (op === "delete") {
    if (existingIdx >= 0) {
      timeline.manualOverrides[existingIdx] = { id: timeline.manualOverrides[existingIdx].id, itemKind, itemId, op: "delete", data: {}, updatedAt: now };
    } else {
      timeline.manualOverrides.push({ id: `ov:${now}:${Math.random().toString(36).slice(2, 8)}`, itemKind, itemId, op: "delete", data: {}, updatedAt: now });
    }
  } else if (existingIdx >= 0 && timeline.manualOverrides[existingIdx].op !== "delete") {
    timeline.manualOverrides[existingIdx] = {
      ...timeline.manualOverrides[existingIdx],
      op: timeline.manualOverrides[existingIdx].op === "upsert" ? "upsert" : op,
      data: { ...timeline.manualOverrides[existingIdx].data, ...data },
      updatedAt: now,
    };
  } else {
    timeline.manualOverrides.push({
      id: `ov:${now}:${Math.random().toString(36).slice(2, 8)}`,
      itemKind,
      itemId,
      op,
      data,
      updatedAt: now,
    });
  }
  timeline.reduced = reduceLedger(timeline);
  timeline.revision += 1;
  timeline.updatedAt = now;
}

export function recordCacheTurn(
  timeline: LedgerTimelineV1,
  input: {
    prefixHash: string;
    chronicleSignature: string;
    prefixChars: number;
    totalPromptChars: number;
    rawHistoryTokens: number;
    compiledChronicleTokens: number;
    dynamicRecallTokens: number;
    splicedVolumeCount?: number;
    splicedArcCount: number;
    splicedChapterCount: number;
    verbatimMessageCount: number;
    reasonOverride?: CacheEventReason;
  },
): CacheTurnTelemetry {
  const prevHash = timeline.cache.lastPrefixHash;
  const prevSig = timeline.cache.lastChronicleSignature;
  const volCount = input.splicedVolumeCount ?? 0;
  let reason: CacheEventReason;
  if (input.reasonOverride) {
    reason = input.reasonOverride;
  } else if (!prevHash) {
    reason = "cold_start";
  } else if (prevHash === input.prefixHash) {
    reason = "cache_hit";
  } else if (prevSig && prevSig !== input.chronicleSignature) {
    reason = volCount > (timeline.cache.lastTurn?.splicedVolumeCount ?? 0)
      ? "volume_consolidated"
      : input.splicedArcCount > (timeline.cache.lastTurn?.splicedArcCount ?? 0)
        ? "arc_consolidated"
        : "chapter_sealed";
  } else {
    reason = "prefix_changed";
  }

  const cachedPrefixRatio =
    reason === "cache_hit" && input.totalPromptChars > 0
      ? Math.min(1, Math.max(0, input.prefixChars / input.totalPromptChars))
      : 0;
  const compressionRatio =
    input.rawHistoryTokens > 0
      ? Math.max(0, 1 - (input.compiledChronicleTokens + input.dynamicRecallTokens) / input.rawHistoryTokens)
      : 0;

  const turn: CacheTurnTelemetry = {
    capturedAt: Date.now(),
    prefixHash: input.prefixHash,
    prefixChars: input.prefixChars,
    totalPromptChars: input.totalPromptChars,
    cachedPrefixRatio,
    reason,
    rawHistoryTokens: input.rawHistoryTokens,
    compiledChronicleTokens: input.compiledChronicleTokens,
    dynamicRecallTokens: input.dynamicRecallTokens,
    compressionRatio,
    splicedVolumeCount: volCount,
    splicedArcCount: input.splicedArcCount,
    splicedChapterCount: input.splicedChapterCount,
    verbatimMessageCount: input.verbatimMessageCount,
  };

  timeline.cache.totalTurns += 1;
  if (reason === "cache_hit") timeline.cache.cacheHits += 1;
  const measurableTurns = Math.max(1, timeline.cache.totalTurns - 1);
  timeline.cache.hitRate = timeline.cache.totalTurns <= 1 ? 0 : timeline.cache.cacheHits / measurableTurns;
  timeline.cache.lastPrefixHash = input.prefixHash;
  timeline.cache.lastChronicleSignature = input.chronicleSignature;
  timeline.cache.lastTurn = turn;
  timeline.cache.recentTurns = [...timeline.cache.recentTurns.slice(-19), turn];
  return turn;
}

export function cloneForkTimeline(
  source: LedgerTimelineV1,
  forkedChatId: string,
  sourceMessages: readonly ChatMessageLike[],
  forkMessages: readonly ChatMessageLike[],
): LedgerTimelineV1 {
  const sourceIndexById = new Map(sourceMessages.map((m) => [m.id, m.index_in_chat ?? 0]));
  const forkByIndex = new Map(forkMessages.map((m) => [m.index_in_chat ?? 0, m]));
  const idMap = new Map<string, ChatMessageLike>();
  for (const [srcId, idx] of sourceIndexById) {
    const target = forkByIndex.get(idx);
    if (target) idMap.set(srcId, target);
  }

  const copy = JSON.parse(JSON.stringify(source)) as LedgerTimelineV1;
  copy.chatId = forkedChatId;
  copy.revision = 0;
  copy.updatedAt = Date.now();
  copy.cache = createEmptyCacheSummary();

  // Remap events to forked message IDs and drop any post-fork events.
  copy.events = copy.events.flatMap((ev) => {
    const target = idMap.get(ev.evidence.messageId);
    if (!target) return [];
    const targetHash = messageContentHash(target);
    if (targetHash !== ev.evidence.contentHash) return [];
    return [
      {
        ...ev,
        evidence: {
          ...ev.evidence,
          messageId: target.id,
          messageIndex: target.index_in_chat ?? ev.evidence.messageIndex,
        },
      },
    ];
  });

  // Remap analyzed hashes.
  const nextHashes: Record<string, string> = {};
  for (const [srcId, hash] of Object.entries(copy.analyzedMessageHashes)) {
    const target = idMap.get(srcId);
    if (target && messageContentHash(target) === hash) {
      nextHashes[target.id] = hash;
    }
  }
  copy.analyzedMessageHashes = nextHashes;

  // Remap chapters fully contained inside the forked prefix.
  const survivingChapterIds = new Set<string>();
  copy.chapters = copy.chapters.flatMap((chapter) => {
    const mappedIds: string[] = [];
    const mappedFingerprints: Record<string, string> = {};
    for (const srcId of chapter.sourceMessageIds) {
      const target = idMap.get(srcId);
      const expected = chapter.sourceFingerprints[srcId];
      if (!target || !expected || messageContentHash(target) !== expected) return [];
      mappedIds.push(target.id);
      mappedFingerprints[target.id] = expected;
    }
    survivingChapterIds.add(chapter.id);
    return [
      {
        ...chapter,
        sourceMessageIds: mappedIds,
        sourceFingerprints: mappedFingerprints,
      },
    ];
  });

  // Remap arcs whose chapters all survived.
  copy.arcs = copy.arcs.flatMap((arc) => {
    if (!arc.chapterIds.every((cid) => survivingChapterIds.has(cid))) return [];
    const mappedSources = arc.sourceMessageIds.map((srcId) => idMap.get(srcId)?.id).filter((id): id is string => Boolean(id));
    return [{ ...arc, sourceMessageIds: mappedSources }];
  });

  const survivingArcIds = new Set(copy.arcs.map((a) => a.id));
  copy.volumes = (copy.volumes ?? []).flatMap((vol) => {
    if (!vol.arcIds.every((aid) => survivingArcIds.has(aid))) return [];
    const mappedSources = vol.sourceMessageIds.map((srcId) => idMap.get(srcId)?.id).filter((id): id is string => Boolean(id));
    return [{ ...vol, sourceMessageIds: mappedSources }];
  });
  const survivingVolIds = new Set(copy.volumes.map((v) => v.id));
  for (const arc of copy.arcs) {
    if (arc.consolidatedIntoVolumeId && !survivingVolIds.has(arc.consolidatedIntoVolumeId)) {
      arc.consolidatedIntoVolumeId = null;
    }
  }
  for (const chapter of copy.chapters) {
    if (chapter.consolidatedIntoArcId && !survivingArcIds.has(chapter.consolidatedIntoArcId)) {
      chapter.consolidatedIntoArcId = null;
    }
  }

  reconcileTimelineWithTranscript(copy, forkMessages);
  return copy;
}

export function makeArchive(timeline: LedgerTimelineV1): LedgerArchiveV1 {
  return {
    format: "lumi_memory.archive.v1",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    sourceChatId: timeline.chatId,
    timeline: JSON.parse(JSON.stringify(timeline)) as LedgerTimelineV1,
  };
}

export function parseArchive(input: unknown): LedgerTimelineV1 {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid LumiMemory archive.");
  }
  const obj = input as Record<string, unknown>;
  if (obj.format !== "lumi_memory.archive.v1" || obj.schemaVersion !== SCHEMA_VERSION) {
    throw new Error("Unsupported LumiMemory archive format.");
  }
  const sourceChatId = typeof obj.sourceChatId === "string" ? obj.sourceChatId.trim() : "";
  if (!sourceChatId || !obj.timeline || typeof obj.timeline !== "object") {
    throw new Error("Incomplete LumiMemory archive.");
  }
  return normalizeTimeline(obj.timeline, sourceChatId);
}
