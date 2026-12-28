declare const spindle: import("lumiverse-spindle-types").SpindleAPI;

import { messageContentHash, uniqueStrings } from "./engine";
import type {
  ArcCandidate,
  SealCandidate,
  VolumeCandidate,
} from "./chapters";
import type {
  ChatMessageLike,
  ControllerRunRecord,
  LedgerEvent,
  LedgerEventKind,
  LedgerTimelineV1,
  LumiMemorySettings,
} from "./types";

const THINK_BLOCK_RE = /<think[\s\S]*?<\/think>/gi;
const VALID_EVENT_KINDS = new Set<LedgerEventKind>([
  "add_fact",
  "supersede_fact",
  "retract_fact",
  "open_thread",
  "update_thread",
  "resolve_thread",
  "abandon_thread",
  "set_secret",
  "reveal_secret",
  "set_relation",
  "add_anchor",
  "resolve_anchor",
  "scene_shift",
]);

const rpmHistory = new Map<string, number[]>();
/** Models/providers that reject `thinking.type.disabled` and require `effort: "low"` adaptive thinking. */
const adaptiveLowEffortModels = new Set<string>();
/** Models/providers whose streaming tool-calling is flaky or unsupported; use plain JSON output instead. */
const plainJsonOnlyModels = new Set<string>();

export function resetControllerCompatibilityCaches(): void {
  adaptiveLowEffortModels.clear();
  plainJsonOnlyModels.clear();
}

function isReasoningOffUnsupportedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLocaleLowerCase();
  return (
    lower.includes("thinking.type.disabled") ||
    (lower.includes("thinking") && lower.includes("adaptive")) ||
    (lower.includes("disabled") && lower.includes("not supported") && lower.includes("thinking"))
  );
}

function isToolCallFailureError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLocaleLowerCase();
  return (
    lower.includes("tool call") ||
    lower.includes("tool_call") ||
    lower.includes("tool use") ||
    lower.includes("tool_use") ||
    lower.includes("function_call") ||
    lower.includes("function call") ||
    (lower.includes("tools") &&
      (lower.includes("not supported") ||
        lower.includes("unsupported") ||
        lower.includes("invalid") ||
        lower.includes("malformed")))
  );
}

export function isAbortError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "name" in error && (error as { name?: string }).name === "AbortError");
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function sanitizeControllerText(value: string): string {
  return value
    .replace(THINK_BLOCK_RE, "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
}

/**
 * Extracts the first valid JSON object from a model reply, handling
 * leaked <think> tags, markdown fences, and prose preambles (DeepSeek/Gemini).
 */
export function parseJsonValue(content: string): unknown {
  const cleaned = sanitizeControllerText(content);
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as unknown;
  } catch {
    // Scan balanced {...} blocks in order and return the first valid JSON object.
    let depth = 0;
    let start = -1;
    let inString = false;
    let escaped = false;
    for (let i = 0; i < cleaned.length; i += 1) {
      const ch = cleaned[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === "{") {
        if (depth === 0) start = i;
        depth += 1;
      } else if (ch === "}") {
        if (depth > 0) {
          depth -= 1;
          if (depth === 0 && start >= 0) {
            const candidate = cleaned.slice(start, i + 1);
            try {
              return JSON.parse(candidate) as unknown;
            } catch {
              start = -1;
            }
          }
        }
      }
    }
    return null;
  }
}

async function waitForRpmSlot(userId: string, rpm: number, signal?: AbortSignal): Promise<void> {
  if (rpm <= 0) return;
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (rpmHistory.get(userId) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= rpm) {
    const waitMs = Math.max(50, windowMs - (now - recent[0]) + 25);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, waitMs);
      const onAbort = () => {
        clearTimeout(timer);
        reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }
  const updated = (rpmHistory.get(userId) ?? []).filter((ts) => Date.now() - ts < windowMs);
  updated.push(Date.now());
  rpmHistory.set(userId, updated);
}

interface ResolvedConnection {
  id: string | null;
  provider: string | null;
  model: string | null;
}

async function resolveConnection(
  settings: LumiMemorySettings,
  userId: string,
  fallbackConnectionId?: string | null,
): Promise<ResolvedConnection> {
  const chosenId = settings.controllerConnectionId || fallbackConnectionId || null;
  if (chosenId) {
    const conn = await spindle.connections.get(chosenId, userId).catch(() => null);
    if (conn) {
      return {
        id: conn.id,
        provider: conn.provider ?? null,
        model: settings.controllerModel.trim() || conn.model || null,
      };
    }
  }
  const list = await spindle.connections.list(userId).catch(() => []);
  const def = list.find((c) => c.is_default) ?? list[0] ?? null;
  return {
    id: def?.id ?? null,
    provider: def?.provider ?? null,
    model: settings.controllerModel.trim() || def?.model || null,
  };
}

interface StructuredCallResult {
  parsed: unknown;
  raw: string;
  provider: string | null;
  model: string | null;
  structuredSource: ControllerRunRecord["structuredSource"];
  inputTokens: number | null;
  durationMs: number;
}

async function runStructuredQuietCall(input: {
  userId: string;
  chatId: string | null;
  settings: LumiMemorySettings;
  fallbackConnectionId?: string | null;
  toolName: string;
  toolDescription: string;
  schema: Record<string, unknown>;
  systemPrompt: string;
  userPrompt: string;
  signal?: AbortSignal;
}): Promise<StructuredCallResult> {
  const startedAt = Date.now();
  const conn = await resolveConnection(input.settings, input.userId, input.fallbackConnectionId);
  await waitForRpmSlot(input.userId, input.settings.controllerRequestsPerMinute, input.signal);

  const timeoutMs = input.settings.controllerTimeoutSeconds * 1000;
  const timeoutCtrl = new AbortController();
  const timer = setTimeout(() => timeoutCtrl.abort(new Error(`Sidecar timed out after ${input.settings.controllerTimeoutSeconds}s`)), timeoutMs);
  const onParentAbort = () => timeoutCtrl.abort(input.signal?.reason);
  input.signal?.addEventListener("abort", onParentAbort, { once: true });

  try {
    const modelKey = `${conn.provider ?? ""}:${conn.model ?? ""}`;
    const makePayload = (
      reasoningOverride: { source: "off" } | { source: "custom"; apiReasoning: true; effort: "low" } | undefined,
      includeTools: boolean,
    ) => ({
      type: "quiet",
      messages: [
        {
          role: "system",
          content: includeTools
            ? input.systemPrompt
            : `${input.systemPrompt}\n\nIMPORTANT: Do NOT call any tools or functions. Respond with ONLY one valid JSON object (no markdown fences, no commentary) matching this JSON schema:\n${JSON.stringify(input.schema)}`,
        },
        { role: "user", content: input.userPrompt },
      ],
      parameters: {
        temperature: input.settings.controllerTemperature,
        model: input.settings.controllerModel.trim() || "",
      },
      ...(includeTools
        ? {
            tools: [
              {
                name: input.toolName,
                description: input.toolDescription,
                parameters: input.schema,
              },
            ],
          }
        : {}),
      ...(reasoningOverride ? { reasoning: reasoningOverride } : {}),
      ...(conn.id ? { connection_id: conn.id } : {}),
      ...(input.chatId ? { chat_id: input.chatId } : {}),
      userId: input.userId,
      signal: timeoutCtrl.signal,
    });

    let reasoningMode: { source: "off" } | { source: "custom"; apiReasoning: true; effort: "low" } | undefined =
      !input.settings.disableControllerReasoning
        ? undefined
        : adaptiveLowEffortModels.has(modelKey)
          ? { source: "custom", apiReasoning: true, effort: "low" }
          : { source: "off" };
    let includeTools = !plainJsonOnlyModels.has(modelKey);

    let lastResponse: unknown = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      let response: unknown;
      try {
        response = await spindle.generate.quiet(
          makePayload(reasoningMode, includeTools) as unknown as Parameters<typeof spindle.generate.quiet>[0],
        );
      } catch (err) {
        if (isAbortError(err)) throw err;
        if (reasoningMode?.source === "off" && isReasoningOffUnsupportedError(err)) {
          adaptiveLowEffortModels.add(modelKey);
          reasoningMode = { source: "custom", apiReasoning: true, effort: "low" };
          continue;
        }
        if (includeTools && isToolCallFailureError(err)) {
          plainJsonOnlyModels.add(modelKey);
          includeTools = false;
          continue;
        }
        throw err;
      }

      lastResponse = response;
      const obj = asObject(response);
      const content = sanitizeControllerText(asText(obj.content));
      const reasoning = sanitizeControllerText(asText(obj.reasoning));
      const toolCalls = (Array.isArray(obj.tool_calls) ? obj.tool_calls : []).map(asObject);
      const matchingTool = toolCalls.find((call) => asText(call.name) === input.toolName && Object.keys(asObject(call.args)).length > 0);
      const toolArgs = matchingTool ? asObject(matchingTool.args) : null;
      const contentParsed = toolArgs ? null : parseJsonValue(content);
      const reasoningParsed = toolArgs || contentParsed !== null ? null : parseJsonValue(reasoning);

      const parsed = toolArgs ?? contentParsed ?? reasoningParsed;
      if (parsed === null && includeTools) {
        // Provider returned no usable tool args or JSON; retry once in plain JSON mode without tools.
        includeTools = false;
        continue;
      }

      const structuredSource: ControllerRunRecord["structuredSource"] = toolArgs
        ? "tool"
        : contentParsed !== null
          ? "content_json"
          : reasoningParsed !== null
            ? "reasoning_json"
            : "none";
      const usage = asObject(obj.usage);
      const inputTokens =
        typeof usage.prompt_tokens === "number" && Number.isFinite(usage.prompt_tokens)
          ? Math.max(0, Math.round(usage.prompt_tokens))
          : null;

      return {
        parsed,
        raw: toolArgs ? JSON.stringify(toolArgs) : content || reasoning,
        provider: conn.provider,
        model: conn.model,
        structuredSource,
        inputTokens,
        durationMs: Date.now() - startedAt,
      };
    }

    const fallbackObj = asObject(lastResponse);
    return {
      parsed: null,
      raw: sanitizeControllerText(asText(fallbackObj.content)),
      provider: conn.provider,
      model: conn.model,
      structuredSource: "none",
      inputTokens: null,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", onParentAbort);
  }
}

function renderTranscriptBatch(messages: readonly ChatMessageLike[]): string {
  return messages
    .map((m) => {
      const speaker = m.name?.trim() || m.role;
      return `<message id="${m.id}" index="${m.index_in_chat ?? 0}" role="${m.role}" speaker="${speaker}">\n${m.content}\n</message>`;
    })
    .join("\n");
}

export function buildCompactLedgerSnapshot(timeline: LedgerTimelineV1): Record<string, unknown> {
  const r = timeline.reduced;
  return {
    scene: {
      location: r.scene.location,
      timeCue: r.scene.timeCue,
      presentCast: r.scene.presentCast,
      mood: r.scene.mood,
    },
    activeFacts: Object.values(r.facts)
      .filter((f) => f.status === "active")
      .slice(-40)
      .map((f) => ({ id: f.id, category: f.category, entities: f.entities, text: f.text, locked: f.locked })),
    openThreads: Object.values(r.threads)
      .filter((t) => t.status === "open")
      .slice(-25)
      .map((t) => ({ id: t.id, title: t.title, summary: t.summary, urgency: t.urgency, entities: t.entities, locked: t.locked })),
    activeSecrets: Object.values(r.secrets)
      .filter((s) => s.status === "active")
      .slice(-25)
      .map((s) => ({
        id: s.id,
        summary: s.summary,
        knownBy: s.knownBy,
        concealedFrom: s.concealedFrom,
        falseBeliefs: s.falseBeliefs,
        locked: s.locked,
      })),
    activeRelations: Object.values(r.relations)
      .filter((rel) => rel.status === "active")
      .slice(-25)
      .map((rel) => ({ id: rel.id, from: rel.from, to: rel.to, stance: rel.stance, summary: rel.summary, locked: rel.locked })),
    activeAnchors: Object.values(r.anchors)
      .filter((a) => a.status === "active")
      .slice(-25)
      .map((a) => ({ id: a.id, kind: a.kind, quote: a.quote, note: a.note, entities: a.entities, locked: a.locked })),
  };
}

const EXTRACTION_TOOL_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    events: {
      type: "array",
      description: "Ordered list of novel or state-changing ledger events supported by the transcript batch.",
      items: {
        type: "object",
        properties: {
          kind: {
            type: "string",
            enum: [...VALID_EVENT_KINDS],
          },
          messageId: { type: "string", description: "Exact message id from the batch supporting this event." },
          targetId: {
            type: ["string", "null"],
            description: "Existing ledger item ID when superseding, retracting, updating, resolving, abandoning, or revealing.",
          },
          excerpt: { type: "string", description: "Short verbatim supporting quote or phrase (<= 140 chars)." },
          payload: {
            type: "object",
            description: "Fields for this event kind (e.g. text/category/entities for fact; title/summary/urgency for thread; summary/knownBy/concealedFrom/falseBeliefs for secret; from/to/stance/summary for relation; kind/quote/note for anchor; location/timeCue/presentCast/mood for scene_shift).",
          },
        },
        required: ["kind", "messageId", "payload"],
      },
    },
  },
  required: ["events"],
};

const EXTRACTION_SYSTEM_PROMPT = [
  "You are LumiMemory's event-sourced continuity analyst for interactive roleplay.",
  "Call the lumi_memory_extract_v1 tool (or reply with raw JSON matching its schema) exactly once.",
  "You receive the current reduced story ledger (with item IDs) and a batch of new chat messages.",
  "Reconcile every candidate detail against the existing ledger BEFORE emitting an event:",
  "- COVERED: already captured in activeFacts, openThreads, activeSecrets, activeRelations, or activeAnchors -> emit NOTHING.",
  "- SUPERSEDED: an existing unlocked fact changed or was contradicted -> emit supersede_fact with its exact targetId and new text.",
  "- RESOLVED / ABANDONED: an open thread or active anchor clearly concluded -> emit resolve_thread, abandon_thread, or resolve_anchor with its exact targetId.",
  "- REVEALED: a character learned an active secret -> emit reveal_secret with targetId and payload.revealedTo (and payload.revealedToAll=true only if no longer secret).",
  "- NOVEL: genuinely new durable story state -> emit add_fact, open_thread, set_secret, set_relation, or add_anchor.",
  "NEVER target an item with locked=true.",
  "Use add_anchor ONLY for exact wording, vows, promises, nicknames, physical injuries, distinctive objects, or Chekhov's-gun hooks that must survive future summarization verbatim.",
  "Use set_secret whenever information is known by some characters and hidden from others; accurately populate knownBy, concealedFrom, and falseBeliefs.",
  "Emit scene_shift whenever the location, time of day/date, mood, or presentCast changes noticeably (this marks natural chapter boundaries).",
  "Every event MUST cite an exact messageId from the supplied batch. Returning an empty events array is valid when nothing durable changed.",
].join("\n");

export function normalizeExtractionEvents(
  parsed: unknown,
  batchMessages: readonly ChatMessageLike[],
): LedgerEvent[] {
  const obj = asObject(parsed);
  const rawEvents = Array.isArray(obj.events) ? obj.events : [];
  const msgById = new Map(batchMessages.map((m) => [m.id, m]));
  const seenKeys = new Set<string>();
  const now = Date.now();
  const events: LedgerEvent[] = [];

  for (let i = 0; i < rawEvents.length; i += 1) {
    const item = asObject(rawEvents[i]);
    const kind = asText(item.kind) as LedgerEventKind;
    if (!VALID_EVENT_KINDS.has(kind)) continue;
    const msgId = asText(item.messageId);
    const sourceMsg = msgById.get(msgId);
    if (!sourceMsg) continue;
    const targetId = asText(item.targetId) || null;
    const payload = asObject(item.payload);
    // Validate required payload fields per kind.
    if ((kind === "add_fact" || kind === "supersede_fact") && !asText(payload.text)) continue;
    if ((kind === "retract_fact" || kind === "resolve_thread" || kind === "abandon_thread" || kind === "reveal_secret" || kind === "resolve_anchor") && !targetId) continue;
    if (kind === "open_thread" && !asText(payload.title) && !asText(payload.summary)) continue;
    if (kind === "set_secret" && !asText(payload.summary)) continue;
    if (kind === "set_relation" && (!asText(payload.from) || !asText(payload.to))) continue;
    if (kind === "add_anchor" && !asText(payload.quote)) continue;

    const dedupeKey = `${kind}|${msgId}|${targetId ?? ""}|${JSON.stringify(payload)}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    events.push({
      id: `ev:${now.toString(36)}:${i}:${Math.random().toString(36).slice(2, 7)}`,
      kind,
      targetId,
      evidence: {
        messageId: sourceMsg.id,
        messageIndex: sourceMsg.index_in_chat ?? 0,
        contentHash: messageContentHash(sourceMsg),
        excerpt: asText(item.excerpt).slice(0, 160),
      },
      timestamp: now + i,
      payload,
    });
  }

  return events;
}

export async function extractLedgerEvents(input: {
  userId: string;
  chatId: string;
  timeline: LedgerTimelineV1;
  batch: ChatMessageLike[];
  settings: LumiMemorySettings;
  fallbackConnectionId?: string | null;
  signal?: AbortSignal;
}): Promise<{ events: LedgerEvent[]; run: ControllerRunRecord }> {
  const startedAt = Date.now();
  const compact = buildCompactLedgerSnapshot(input.timeline);
  const userPrompt = [
    "<current_ledger>",
    JSON.stringify(compact, null, 2),
    "</current_ledger>",
    "",
    "<transcript_batch>",
    renderTranscriptBatch(input.batch),
    "</transcript_batch>",
  ].join("\n");

  try {
    const res = await runStructuredQuietCall({
      userId: input.userId,
      chatId: input.chatId,
      settings: input.settings,
      fallbackConnectionId: input.fallbackConnectionId,
      toolName: "lumi_memory_extract_v1",
      toolDescription: "Emit reconciled event-sourced updates for LumiMemory.",
      schema: EXTRACTION_TOOL_SCHEMA,
      systemPrompt: EXTRACTION_SYSTEM_PROMPT,
      userPrompt,
      signal: input.signal,
    });
    if (!res.parsed) {
      throw new Error("Controller returned no valid JSON structure for ledger extraction.");
    }
    const events = normalizeExtractionEvents(res.parsed, input.batch);
    return {
      events,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "extract",
        startedAt,
        durationMs: res.durationMs,
        ok: true,
        provider: res.provider,
        model: res.model,
        structuredSource: res.structuredSource,
        inputTokens: res.inputTokens,
        summary: `Analyzed ${input.batch.length} messages → ${events.length} ledger event${events.length === 1 ? "" : "s"}.`,
        error: null,
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      events: [],
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "extract",
        startedAt,
        durationMs: Date.now() - startedAt,
        ok: false,
        provider: null,
        model: null,
        structuredSource: "none",
        inputTokens: null,
        summary: "Ledger extraction failed.",
        error: msg,
      },
    };
  }
}

const CHAPTER_TOOL_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    title: { type: "string", description: "Concise 2-6 word evocative chapter title." },
    deltaSummary: {
      type: "string",
      description: "Dense narrative-delta summary (2-6 sentences). Do NOT repeat facts already established in prior chapters; focus only on new plot beats, choices, emotional shifts, and consequences.",
    },
    entities: {
      type: "array",
      items: { type: "string" },
      description: "Key characters, factions, locations, or artifacts central to this chapter.",
    },
  },
  required: ["title", "deltaSummary", "entities"],
};

const CHAPTER_SYSTEM_PROMPT = [
  "You are LumiMemory's delta-compression archivist.",
  "Call lumi_memory_seal_chapter_v1 (or reply with raw JSON) exactly once.",
  "Compress the given scene/messages into a tight, high-signal NARRATIVE DELTA chapter summary.",
  "Rules:",
  "1. NEVER re-explain world lore, backstories, or facts already established in prior_chronicle.",
  "2. Preserve causal chains, decisive dialogue outcomes, physical changes, emotional turning points, and unresolved hooks.",
  "3. Keep it crisp (roughly 60-180 words): dense and concrete, never vague meta-commentary like 'they talked about their feelings'.",
  "4. Maintain objective past tense and exact character names.",
].join("\n");

export function normalizeChapterOutput(parsed: unknown, fallbackNumber: number): {
  title: string;
  deltaSummary: string;
  entities: string[];
} | null {
  const obj = asObject(parsed);
  const deltaSummary = asText(obj.deltaSummary || obj.summary);
  if (!deltaSummary) return null;
  const title = asText(obj.title) || `Chapter ${fallbackNumber}`;
  const entities = Array.isArray(obj.entities)
    ? uniqueStrings(obj.entities.filter((v): v is string => typeof v === "string"))
    : [];
  return { title, deltaSummary, entities };
}

export async function sealChapterWithController(input: {
  userId: string;
  chatId: string;
  timeline: LedgerTimelineV1;
  candidate: SealCandidate;
  settings: LumiMemorySettings;
  fallbackConnectionId?: string | null;
  signal?: AbortSignal;
}): Promise<{ result: { title: string; deltaSummary: string; entities: string[] } | null; run: ControllerRunRecord }> {
  const startedAt = Date.now();
  const nextNumber = input.timeline.chapters.reduce((max, c) => Math.max(max, c.number), 0) + 1;
  const priorChronicle = [
    ...input.timeline.arcs.map((a) => `Arc ${a.number} (${a.title}): ${a.summary}`),
    ...input.timeline.chapters
      .filter((c) => !c.consolidatedIntoArcId)
      .slice(-6)
      .map((c) => `Chapter ${c.number} (${c.title}): ${c.deltaSummary}`),
  ].join("\n");

  const userPrompt = [
    priorChronicle ? `<prior_chronicle>\n${priorChronicle}\n</prior_chronicle>` : "<prior_chronicle>(Start of story)</prior_chronicle>",
    "",
    "<messages_to_seal>",
    renderTranscriptBatch(input.candidate.messages),
    "</messages_to_seal>",
  ].join("\n");

  try {
    const res = await runStructuredQuietCall({
      userId: input.userId,
      chatId: input.chatId,
      settings: input.settings,
      fallbackConnectionId: input.fallbackConnectionId,
      toolName: "lumi_memory_seal_chapter_v1",
      toolDescription: "Produce a delta-only chapter summary.",
      schema: CHAPTER_TOOL_SCHEMA,
      systemPrompt: CHAPTER_SYSTEM_PROMPT,
      userPrompt,
      signal: input.signal,
    });
    const normalized = normalizeChapterOutput(res.parsed, nextNumber);
    if (!normalized) throw new Error("Controller returned empty or invalid chapter summary.");
    return {
      result: normalized,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "seal_chapter",
        startedAt,
        durationMs: res.durationMs,
        ok: true,
        provider: res.provider,
        model: res.model,
        structuredSource: res.structuredSource,
        inputTokens: res.inputTokens,
        summary: `Sealed Chapter ${nextNumber}: "${normalized.title}" (${input.candidate.messages.length} msgs).`,
        error: null,
      },
    };
  } catch (error) {
    return {
      result: null,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "seal_chapter",
        startedAt,
        durationMs: Date.now() - startedAt,
        ok: false,
        provider: null,
        model: null,
        structuredSource: "none",
        inputTokens: null,
        summary: "Chapter sealing failed.",
        error: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

const ARC_TOOL_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    title: { type: "string", description: "Concise 2-6 word evocative Arc title." },
    summary: {
      type: "string",
      description: "Cohesive multi-chapter Arc summary (4-8 sentences) preserving major plot turns, character arcs, and lasting consequences.",
    },
  },
  required: ["title", "summary"],
};

const ARC_SYSTEM_PROMPT = [
  "You are LumiMemory's long-form Arc consolidator.",
  "Call lumi_memory_consolidate_arc_v1 (or reply with raw JSON) exactly once.",
  "Synthesize the given sequence of chapters into one durable, high-signal Arc summary.",
  "Unresolved verbatim anchors (exact vows, injuries, nicknames, key items) are stored separately outside the Arc, so focus the Arc on plot trajectory, turning points, relationship shifts, and irreversible consequences.",
].join("\n");

export function normalizeArcOutput(parsed: unknown, fallbackNumber: number): { title: string; summary: string } | null {
  const obj = asObject(parsed);
  const summary = asText(obj.summary);
  if (!summary) return null;
  return {
    title: asText(obj.title) || `Arc ${fallbackNumber}`,
    summary,
  };
}

export async function consolidateArcWithController(input: {
  userId: string;
  chatId: string;
  timeline: LedgerTimelineV1;
  candidate: ArcCandidate;
  settings: LumiMemorySettings;
  fallbackConnectionId?: string | null;
  signal?: AbortSignal;
}): Promise<{ result: { title: string; summary: string } | null; run: ControllerRunRecord }> {
  const startedAt = Date.now();
  const nextNumber = input.timeline.arcs.reduce((max, a) => Math.max(max, a.number), 0) + 1;
  const chaptersText = input.candidate.chapters
    .map((c) => `Chapter ${c.number} — ${c.title}:\n${c.deltaSummary}`)
    .join("\n\n");
  const anchorsText = input.candidate.preservedAnchors
    .map((a) => `- [${a.kind}] "${a.quote}"`)
    .join("\n");

  const userPrompt = [
    "<chapters_to_consolidate>",
    chaptersText,
    "</chapters_to_consolidate>",
    anchorsText ? `\n<preserved_verbatim_anchors>\n${anchorsText}\n</preserved_verbatim_anchors>` : "",
  ].join("\n");

  try {
    const res = await runStructuredQuietCall({
      userId: input.userId,
      chatId: input.chatId,
      settings: input.settings,
      fallbackConnectionId: input.fallbackConnectionId,
      toolName: "lumi_memory_consolidate_arc_v1",
      toolDescription: "Consolidate sealed chapters into a cohesive Arc summary.",
      schema: ARC_TOOL_SCHEMA,
      systemPrompt: ARC_SYSTEM_PROMPT,
      userPrompt,
      signal: input.signal,
    });
    const normalized = normalizeArcOutput(res.parsed, nextNumber);
    if (!normalized) throw new Error("Controller returned empty or invalid Arc summary.");
    return {
      result: normalized,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "consolidate_arc",
        startedAt,
        durationMs: res.durationMs,
        ok: true,
        provider: res.provider,
        model: res.model,
        structuredSource: res.structuredSource,
        inputTokens: res.inputTokens,
        summary: `Consolidated ${input.candidate.chapters.length} chapters into Arc ${nextNumber}: "${normalized.title}".`,
        error: null,
      },
    };
  } catch (error) {
    return {
      result: null,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "consolidate_arc",
        startedAt,
        durationMs: Date.now() - startedAt,
        ok: false,
        provider: null,
        model: null,
        structuredSource: "none",
        inputTokens: null,
        summary: "Arc consolidation failed.",
        error: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

const VOLUME_TOOL_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    title: { type: "string", description: "Concise 2-6 word evocative Volume title." },
    summary: {
      type: "string",
      description: "High-level multi-arc Volume chronicle (5-10 sentences) preserving overarching plot trajectory, major character transformations, and irreversible world changes.",
    },
  },
  required: ["title", "summary"],
};

const VOLUME_SYSTEM_PROMPT = [
  "You are LumiMemory's marathon-campaign Volume consolidator.",
  "Call lumi_memory_consolidate_volume_v1 (or reply with raw JSON) exactly once.",
  "Synthesize the given sequence of Arcs into one compact, enduring Volume chronicle.",
  "All unresolved verbatim anchors (vows, injuries, nicknames, key items) are preserved separately outside the Volume, so focus on macro story momentum, major alliances/betrayals, and permanent consequences.",
].join("\n");

export async function consolidateVolumeWithController(input: {
  userId: string;
  chatId: string;
  timeline: LedgerTimelineV1;
  candidate: VolumeCandidate;
  settings: LumiMemorySettings;
  fallbackConnectionId?: string | null;
  signal?: AbortSignal;
}): Promise<{ result: { title: string; summary: string } | null; run: ControllerRunRecord }> {
  const startedAt = Date.now();
  const nextNumber = (input.timeline.volumes ?? []).reduce((max, v) => Math.max(max, v.number), 0) + 1;
  const arcsText = input.candidate.arcs.map((a) => `Arc ${a.number} — ${a.title}:\n${a.summary}`).join("\n\n");
  const anchorsText = input.candidate.preservedAnchors.map((a) => `- [${a.kind}] "${a.quote}"`).join("\n");

  const userPrompt = [
    "<arcs_to_consolidate>",
    arcsText,
    "</arcs_to_consolidate>",
    anchorsText ? `\n<preserved_verbatim_anchors>\n${anchorsText}\n</preserved_verbatim_anchors>` : "",
  ].join("\n");

  try {
    const res = await runStructuredQuietCall({
      userId: input.userId,
      chatId: input.chatId,
      settings: input.settings,
      fallbackConnectionId: input.fallbackConnectionId,
      toolName: "lumi_memory_consolidate_volume_v1",
      toolDescription: "Consolidate sealed arcs into a cohesive Volume chronicle.",
      schema: VOLUME_TOOL_SCHEMA,
      systemPrompt: VOLUME_SYSTEM_PROMPT,
      userPrompt,
      signal: input.signal,
    });
    const normalized = normalizeArcOutput(res.parsed, nextNumber);
    if (!normalized) throw new Error("Controller returned empty or invalid Volume summary.");
    return {
      result: { title: normalized.title.replace(/^Arc /, "Volume "), summary: normalized.summary },
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "consolidate_volume",
        startedAt,
        durationMs: res.durationMs,
        ok: true,
        provider: res.provider,
        model: res.model,
        structuredSource: res.structuredSource,
        inputTokens: res.inputTokens,
        summary: `Consolidated ${input.candidate.arcs.length} arcs into Volume ${nextNumber}: "${normalized.title}".`,
        error: null,
      },
    };
  } catch (error) {
    return {
      result: null,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "consolidate_volume",
        startedAt,
        durationMs: Date.now() - startedAt,
        ok: false,
        provider: null,
        model: null,
        structuredSource: "none",
        inputTokens: null,
        summary: "Volume consolidation failed.",
        error: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

export async function testControllerConnection(input: {
  userId: string;
  chatId: string | null;
  settings: LumiMemorySettings;
  fallbackConnectionId?: string | null;
}): Promise<{ ok: boolean; message: string; durationMs: number; provider: string | null; model: string | null }> {
  const startedAt = Date.now();
  try {
    const res = await runStructuredQuietCall({
      userId: input.userId,
      chatId: input.chatId,
      settings: input.settings,
      fallbackConnectionId: input.fallbackConnectionId,
      toolName: "lumi_memory_ping_v1",
      toolDescription: "Confirm structured output connectivity.",
      schema: {
        type: "object",
        properties: { ok: { type: "boolean" }, note: { type: "string" } },
        required: ["ok"],
      },
      systemPrompt: "Respond by calling lumi_memory_ping_v1 with ok=true, or return {\"ok\":true}.",
      userPrompt: "Connectivity check.",
    });
    const parsed = asObject(res.parsed);
    const ok = Boolean(parsed.ok);
    return {
      ok,
      message: ok
        ? `Connected (${res.structuredSource}) in ${res.durationMs}ms.`
        : "Model replied, but did not return valid structured JSON.",
      durationMs: res.durationMs,
      provider: res.provider,
      model: res.model,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - startedAt,
      provider: null,
      model: null,
    };
  }
}
