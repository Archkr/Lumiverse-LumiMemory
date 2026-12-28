declare const spindle: import("lumiverse-spindle-types").SpindleAPI;

import type { LlmMessageDTO } from "lumiverse-spindle-types";
import {
  buildArcRecord,
  buildChapterRecord,
  buildVolumeRecord,
  selectArcCandidate,
  selectSealCandidate,
  selectVolumeCandidate,
} from "./chapters";
import { compilePrompt, renderArcBlock, renderChapterBlock, renderVolumeBlock } from "./compiler";
import {
  consolidateArcWithController,
  consolidateVolumeWithController,
  extractLedgerEvents,
  isAbortError,
  sealChapterWithController,
  testControllerConnection,
} from "./controller";
import { evaluateMemoryDecisions, testDecisionConnection } from "./decisions";
import {
  cloneForkTimeline,
  DEFAULT_SETTINGS,
  makeArchive,
  messageContentHash,
  normalizeSettings,
  parseArchive,
  reconcileTimelineWithTranscript,
  recordCacheTurn,
  recordManualOverride,
  reduceLedger,
  selectTranscriptMessages,
  stableHash,
} from "./engine";
import {
  extractPresentCastFromExternalSnapshot,
  makeMemoryLumiStateSnapshot,
} from "./lumi-state";
import {
  deleteTimeline,
  loadSettings,
  loadTimeline,
  saveSettings,
  saveTimeline,
} from "./storage";
import {
  EXTENSION_ID,
  EXTENSION_VERSION,
  type BackendToFrontend,
  type ChatMessageLike,
  type ConnectionOption,
  type ControllerRunRecord,
  type DecisionConnectionOption,
  type FrontendState,
  type FrontendToBackend,
  type LedgerTimelineV1,
  type LumiMemorySettings,
  type PermissionState,
  type PromptCompilationPreview,
} from "./types";

const INTERCEPTOR_PRIORITY = 115;
const RECONCILE_DEBOUNCE_MS = 650;

const timelines = new Map<string, LedgerTimelineV1>();
const settingsCache = new Map<string, LumiMemorySettings>();
const activeChats = new Map<string, { chatId: string | null; characterId: string | null }>();
const chatUsers = new Map<string, string>();
const activeConnectionByUser = new Map<string, string | null>();
const operations = new Map<string, Promise<void>>();
const reconcileTimers = new Map<string, ReturnType<typeof setTimeout>>();
const abortControllers = new Map<string, AbortController>();
const liveGenerationsByChat = new Set<string>();
const busyPhases = new Map<string, string | null>();
const recentRunsByUser = new Map<string, ControllerRunRecord[]>();
const lastPreviewByChat = new Map<string, PromptCompilationPreview>();
const prevCompiledHashesByChat = new Map<string, { hashes: string[]; tokens: number[]; prefixBoundary: number }>();
let lastFrontendUserId: string | null = null;

function keyFor(userId: string, chatId: string): string {
  return `${userId}:${chatId}`;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readStr(value: unknown, keys: string[]): string | null {
  const obj = asObject(value);
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return null;
}

function rememberChatUser(chatId: string | null | undefined, userId: string | null | undefined): void {
  if (chatId && userId) chatUsers.set(chatId, userId);
}

function resolveUserId(chatId?: string | null, eventUserId?: string | null): string | null {
  return eventUserId || (chatId ? chatUsers.get(chatId) : null) || lastFrontendUserId;
}

function hasPermission(id: string): boolean {
  try {
    return spindle.permissions.has(id);
  } catch {
    return false;
  }
}

function currentPermissions(): PermissionState {
  return {
    generation: hasPermission("generation"),
    interceptor: hasPermission("interceptor"),
    chats: hasPermission("chats"),
    chatMutation: hasPermission("chat_mutation"),
    characters: hasPermission("characters"),
    personas: hasPermission("personas"),
    uiPanels: hasPermission("ui_panels"),
    embeddings: hasPermission("embeddings"),
    decisions: hasPermission("decisions"),
    worldBooks: hasPermission("world_books"),
  };
}

function send(message: BackendToFrontend, userId: string): void {
  spindle.sendToFrontend(message, userId);
}

function pushRun(userId: string, run: ControllerRunRecord): void {
  const list = recentRunsByUser.get(userId) ?? [];
  recentRunsByUser.set(userId, [run, ...list].slice(0, 20));
}

async function getSettings(userId: string): Promise<LumiMemorySettings> {
  const cached = settingsCache.get(userId);
  if (cached) return cached;
  const loaded = await loadSettings(userId);
  settingsCache.set(userId, loaded);
  return loaded;
}

async function getTimeline(chatId: string, userId: string): Promise<LedgerTimelineV1> {
  const k = keyFor(userId, chatId);
  const cached = timelines.get(k);
  if (cached) return cached;
  const loaded = await loadTimeline(chatId, userId);
  timelines.set(k, loaded);
  return loaded;
}

async function getChatMessages(chatId: string): Promise<ChatMessageLike[]> {
  if (!hasPermission("chat_mutation")) return [];
  const raw = await spindle.chat.getMessages(chatId);
  return raw.map((m, idx) => ({
    id: m.id,
    role: m.role === "assistant" || m.role === "system" ? m.role : "user",
    content: typeof m.content === "string" ? m.content : "",
    name: typeof m.name === "string" ? m.name : undefined,
    index_in_chat: typeof m.index_in_chat === "number" ? m.index_in_chat : idx,
    swipe_id: typeof m.swipe_id === "number" ? m.swipe_id : undefined,
    is_hidden: Boolean((m as unknown as { is_hidden?: boolean }).is_hidden),
  }));
}

async function listConnections(userId: string): Promise<ConnectionOption[]> {
  if (!hasPermission("generation")) return [];
  const list = await spindle.connections.list(userId).catch(() => []);
  return list.map((c) => ({
    id: c.id,
    name: c.name,
    provider: c.provider,
    model: c.model,
    isDefault: c.is_default,
    hasApiKey: c.has_api_key,
  }));
}

async function listDecisionConnections(userId: string): Promise<DecisionConnectionOption[]> {
  if (!hasPermission("decisions") || typeof spindle.decisions?.listConnections !== "function") return [];
  const list = await spindle.decisions.listConnections({ userId }).catch(() => []);
  return list.map((c) => ({
    id: c.id,
    name: c.name,
    provider: c.provider,
    model: c.model,
    isDefault: c.is_default,
    hasApiKey: c.has_api_key,
  }));
}

async function resolveFallbackConnectionId(userId: string, chatId: string | null): Promise<string | null> {
  if (chatId && hasPermission("chats") && hasPermission("generation")) {
    const chat = await spindle.chats.get(chatId, userId).catch(() => null);
    const pinned = typeof chat?.metadata?.connection_profile_id === "string" ? chat.metadata.connection_profile_id.trim() : "";
    if (pinned) return pinned;
  }
  return activeConnectionByUser.get(userId) ?? null;
}

async function readExternalPresentCast(chatId: string, enabled: boolean): Promise<string[]> {
  if (!enabled) return [];
  const candidates = ["lumi_state.state.current", "lumi_mind.state.current"];
  for (const endpoint of candidates) {
    try {
      const snapshot = await Promise.race([
        spindle.rpcPool.read(endpoint),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 120)),
      ]);
      const cast = extractPresentCastFromExternalSnapshot(snapshot, chatId);
      if (cast.length > 0) return cast;
    } catch {
      // Optional interop partner may not be installed.
    }
  }
  return [];
}

async function embedQueryBestEffort(
  queryText: string,
  timeline: LedgerTimelineV1,
  settings: LumiMemorySettings,
  userId: string,
): Promise<number[] | null> {
  if (!settings.embeddingsEnabled || !hasPermission("embeddings")) return null;
  if (Object.keys(timeline.embeddings).length === 0) return null;
  const trimmed = queryText.trim().slice(-2400);
  if (!trimmed) return null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 900);
    try {
      const res = await spindle.embeddings.embed(
        { texts: [trimmed], input_type: "query", userId },
        { signal: ctrl.signal },
      );
      return res.embeddings[0] ?? null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

async function refreshEmbeddingsForTimeline(
  timeline: LedgerTimelineV1,
  settings: LumiMemorySettings,
  userId: string,
  signal?: AbortSignal,
): Promise<void> {
  if (!settings.embeddingsEnabled || !hasPermission("embeddings")) return;
  const items: Array<{ key: string; text: string; textHash: string }> = [];
  for (const f of Object.values(timeline.reduced.facts)) {
    if (f.status !== "active") continue;
    const text = `[${f.category}] ${f.text} (${f.entities.join(", ")})`;
    items.push({ key: `fact:${f.id}`, text, textHash: stableHash(text) });
  }
  for (const t of Object.values(timeline.reduced.threads)) {
    if (t.status !== "open") continue;
    const text = `${t.title}: ${t.summary} (${t.entities.join(", ")})`;
    items.push({ key: `thread:${t.id}`, text, textHash: stableHash(text) });
  }
  for (const a of Object.values(timeline.reduced.anchors)) {
    if (a.status !== "active") continue;
    const text = `[${a.kind}] ${a.quote} ${a.note}`;
    items.push({ key: `anchor:${a.id}`, text, textHash: stableHash(text) });
  }
  for (const s of Object.values(timeline.reduced.secrets)) {
    if (s.status !== "active") continue;
    const text = `${s.summary} (${s.knownBy.join(", ")})`;
    items.push({ key: `secret:${s.id}`, text, textHash: stableHash(text) });
  }

  const activeKeys = new Set(items.map((item) => item.key));
  for (const existingKey of Object.keys(timeline.embeddings)) {
    if (!activeKeys.has(existingKey)) delete timeline.embeddings[existingKey];
  }

  const missing = items.filter((item) => timeline.embeddings[item.key]?.textHash !== item.textHash).slice(0, 64);
  if (missing.length === 0) return;

  try {
    const res = await spindle.embeddings.embed(
      { texts: missing.map((m) => m.text), input_type: "passage", userId },
      { signal },
    );
    const now = Date.now();
    for (let i = 0; i < missing.length; i += 1) {
      const vec = res.embeddings[i];
      if (!vec) continue;
      timeline.embeddings[missing[i].key] = {
        key: missing[i].key,
        textHash: missing[i].textHash,
        vector: vec,
        model: res.model,
        updatedAt: now,
      };
    }
  } catch {
    // Embeddings are strictly optional enhancement; degrade silently.
  }
}

function publishRpcState(timeline: LedgerTimelineV1 | null): void {
  spindle.rpcPool.sync("state.current", makeMemoryLumiStateSnapshot(timeline), { requires: [] });
}

/** Notify LumiCache (if installed) that a planned chapter/arc/volume rollup intentionally shifted the prefix. */
function bumpCacheEpoch(chatId: string): void {
  try {
    spindle.rpcPool.sync(`cache_epoch.${chatId}`, { epoch: `${Date.now()}` }, { requires: [] });
  } catch {
    // Best-effort interop signal.
  }
}

async function buildFrontendState(
  userId: string,
  requestedChatId?: string | null,
  characterId?: string | null,
): Promise<FrontendState> {
  const active = activeChats.get(userId) ?? { chatId: null, characterId: null };
  const chatId = requestedChatId === undefined ? active.chatId : requestedChatId;
  if (requestedChatId !== undefined || characterId !== undefined) {
    activeChats.set(userId, { chatId: chatId ?? null, characterId: characterId ?? active.characterId });
  }
  const [settings, connections, decisionConnections, timeline] = await Promise.all([
    getSettings(userId),
    listConnections(userId),
    listDecisionConnections(userId),
    chatId ? getTimeline(chatId, userId) : Promise.resolve(null),
  ]);
  const busyKey = chatId ? keyFor(userId, chatId) : null;
  const phase = busyKey ? busyPhases.get(busyKey) ?? null : null;
  return {
    extensionVersion: EXTENSION_VERSION,
    activeChatId: chatId ?? null,
    activeCharacterId: characterId ?? active.characterId ?? null,
    permissions: currentPermissions(),
    settings,
    connections,
    decisionConnections,
    timeline,
    lastPreview: busyKey ? lastPreviewByChat.get(busyKey) ?? null : null,
    recentRuns: recentRunsByUser.get(userId) ?? [],
    busy: { working: Boolean(phase), phase },
  };
}

async function sendState(userId: string, chatId?: string | null, characterId?: string | null): Promise<void> {
  const state = await buildFrontendState(userId, chatId, characterId);
  send({ type: "state", state }, userId);
}

async function persistAndPublish(timeline: LedgerTimelineV1, userId: string, pushToUi = true): Promise<void> {
  await saveTimeline(timeline, userId);
  if (activeChats.get(userId)?.chatId === timeline.chatId) {
    publishRpcState(timeline);
  }
  if (pushToUi) {
    await sendState(userId, timeline.chatId);
  }
}

function enqueue(userId: string, chatId: string, task: () => Promise<void>): Promise<void> {
  const k = keyFor(userId, chatId);
  const prev = operations.get(k) ?? Promise.resolve();
  const next = prev
    .catch(() => undefined)
    .then(task)
    .finally(() => {
      if (operations.get(k) === next) operations.delete(k);
    });
  operations.set(k, next);
  return next;
}

function cancelScheduledReconcile(userId: string, chatId: string): void {
  const k = keyFor(userId, chatId);
  const timer = reconcileTimers.get(k);
  if (timer) {
    clearTimeout(timer);
    reconcileTimers.delete(k);
  }
}

function cancelActiveWork(userId: string, chatId: string): void {
  const k = keyFor(userId, chatId);
  const ctrl = abortControllers.get(k);
  if (ctrl) {
    ctrl.abort();
    abortControllers.delete(k);
  }
}

function scheduleReconcile(userId: string, chatId: string, delayMs = RECONCILE_DEBOUNCE_MS, forceSync = false): void {
  const k = keyFor(userId, chatId);
  cancelScheduledReconcile(userId, chatId);
  const timer = setTimeout(() => {
    reconcileTimers.delete(k);
    void enqueue(userId, chatId, () => reconcileChat(userId, chatId, { forceSync }));
  }, delayMs);
  reconcileTimers.set(k, timer);
}

async function reconcileChat(
  userId: string,
  chatId: string,
  options?: { forceSync?: boolean; rebuild?: boolean; forceSeal?: boolean; forceConsolidate?: boolean },
): Promise<void> {
  const k = keyFor(userId, chatId);
  if (liveGenerationsByChat.has(k) && !options?.forceSync) return;

  const [timeline, settings] = await Promise.all([getTimeline(chatId, userId), getSettings(userId)]);
  if (!timeline.active) return;

  if (options?.rebuild) {
    timeline.events = [];
    timeline.analyzedMessageHashes = {};
    timeline.chapters = timeline.chapters.filter((c) => c.locked);
    timeline.arcs = timeline.arcs.filter((a) => a.locked);
    timeline.volumes = (timeline.volumes ?? []).filter((v) => v.locked);
    timeline.reduced = reduceLedger(timeline);
    timeline.revision += 1;
  }

  const messages = await getChatMessages(chatId);
  const report = reconcileTimelineWithTranscript(timeline, messages);

  if (timeline.paused && !options?.forceSync && !options?.forceSeal && !options?.forceConsolidate) {
    timeline.health = "paused";
    await persistAndPublish(timeline, userId);
    return;
  }

  const allowLlm =
    hasPermission("generation") &&
    (options?.forceSync ||
      options?.rebuild ||
      options?.forceSeal ||
      options?.forceConsolidate ||
      timeline.updateMode !== "manual");

  if (!allowLlm) {
    timeline.health = timeline.pendingMessageCount > 0 ? "waiting" : "ready";
    await persistAndPublish(timeline, userId);
    return;
  }

  const ctrl = new AbortController();
  abortControllers.set(k, ctrl);
  const fallbackConnectionId = await resolveFallbackConnectionId(userId, chatId);

  try {
    timeline.health = "working";
    timeline.error = null;

    // 0. Optional System-1 Decision Model scene-break probe (works even in Window Only mode with 0 full LLM calls!).
    const decisionsReady =
      settings.decisionsEnabled &&
      hasPermission("decisions") &&
      typeof spindle.decisions?.evaluate === "function";

    const isWindowed = timeline.updateMode === "windowed" && !options?.forceSync && !options?.rebuild;
    if (isWindowed && decisionsReady && settings.sealOnSceneShifts) {
      const transcript = selectTranscriptMessages(messages);
      const covered = new Set([
        ...(timeline.volumes ?? []).flatMap((v) => v.sourceMessageIds),
        ...timeline.arcs.flatMap((a) => a.sourceMessageIds),
        ...timeline.chapters.flatMap((c) => c.sourceMessageIds),
      ]);
      const uncovered = transcript.filter((m) => !covered.has(m.id));
      const eligible = uncovered.slice(0, Math.max(0, uncovered.length - settings.verbatimTailMessages));
      if (eligible.length >= settings.minChapterMessages && eligible.length < settings.maxChapterMessages) {
        const boundaryMsg = eligible[eligible.length - 1];
        const alreadyMarked = timeline.events.some(
          (ev) => ev.kind === "scene_shift" && ev.evidence.messageId === boundaryMsg.id,
        );
        if (boundaryMsg && !alreadyMarked) {
          busyPhases.set(k, "Checking scene boundary via Decision model…");
          await sendState(userId, chatId);
          const { verdict, run } = await evaluateMemoryDecisions({
            userId,
            settings,
            priorContextMessages: eligible.slice(0, -1),
            candidateMessages: [boundaryMsg],
            askSceneBoundary: true,
            askWorthExtracting: false,
            signal: ctrl.signal,
          });
          pushRun(userId, run);
          if (verdict.ok && verdict.sceneBoundary) {
            timeline.events.push({
              id: `ev:dec:${Date.now().toString(36)}`,
              kind: "scene_shift",
              targetId: null,
              timestamp: Date.now(),
              evidence: {
                messageId: boundaryMsg.id,
                messageIndex: boundaryMsg.index_in_chat ?? 0,
                contentHash: messageContentHash(boundaryMsg),
                excerpt: boundaryMsg.content.slice(0, 120),
              },
              payload: { mood: "scene transition" },
            });
            timeline.reduced = reduceLedger(timeline);
          }
        }
      }
    }

    // 1. Extract events for pending messages (respecting windowed & lagged modes unless forced).
    const windowCandidate = isWindowed ? selectSealCandidate(timeline, messages, settings) : null;
    if (isWindowed && !windowCandidate) {
      // Windowed mode: do zero full-LLM sidecar calls until enough uncovered messages accumulate (or a Decision scene break seals)!
      timeline.health = timeline.pendingMessageCount > 0 ? "waiting" : "ready";
      await persistAndPublish(timeline, userId);
      return;
    }

    const lagMessages =
      timeline.updateMode === "lagged" && !options?.forceSync && !options?.rebuild
        ? Math.max(1, timeline.updateLagTurns) * 2
        : 0;
    const eligiblePending = isWindowed && windowCandidate
      ? report.pendingMessages.filter((m) => windowCandidate.messages.some((cm) => cm.id === m.id))
      : lagMessages > 0 && report.pendingMessages.length > lagMessages
        ? report.pendingMessages.slice(0, report.pendingMessages.length - lagMessages)
        : lagMessages > 0
          ? []
          : report.pendingMessages;

    if (settings.autoExtractEvents && eligiblePending.length > 0 && !options?.forceSeal && !options?.forceConsolidate) {
      const batchSize = settings.extractionBatchSize;
      const transcript = selectTranscriptMessages(messages);
      for (let i = 0; i < eligiblePending.length; i += batchSize) {
        ctrl.signal.throwIfAborted();
        const batch = eligiblePending.slice(i, i + batchSize);

        // Optional System-1 Decision gate: skip filler turns & detect scene shifts cheaply!
        if (decisionsReady && (settings.decisionSkipFiller || settings.sealOnSceneShifts) && !isWindowed && !options?.rebuild) {
          const firstIdx = transcript.findIndex((m) => m.id === batch[0].id);
          const priorCtx = firstIdx > 0 ? transcript.slice(Math.max(0, firstIdx - 4), firstIdx) : [];
          busyPhases.set(k, `Decision gate (${Math.min(i + batch.length, eligiblePending.length)}/${eligiblePending.length})…`);
          await sendState(userId, chatId);

          const { verdict, run: decRun } = await evaluateMemoryDecisions({
            userId,
            settings,
            priorContextMessages: priorCtx,
            candidateMessages: batch,
            askSceneBoundary: settings.sealOnSceneShifts,
            askWorthExtracting: settings.decisionSkipFiller,
            signal: ctrl.signal,
          });
          pushRun(userId, decRun);

          if (verdict.ok && verdict.sceneBoundary) {
            const shiftMsg = batch[batch.length - 1];
            const exists = timeline.events.some((ev) => ev.kind === "scene_shift" && ev.evidence.messageId === shiftMsg.id);
            if (!exists) {
              timeline.events.push({
                id: `ev:dec:${Date.now().toString(36)}`,
                kind: "scene_shift",
                targetId: null,
                timestamp: Date.now(),
                evidence: {
                  messageId: shiftMsg.id,
                  messageIndex: shiftMsg.index_in_chat ?? 0,
                  contentHash: messageContentHash(shiftMsg),
                  excerpt: shiftMsg.content.slice(0, 120),
                },
                payload: { mood: "scene transition" },
              });
            }
          }

          if (verdict.ok && settings.decisionSkipFiller && verdict.confidentSkipExtraction) {
            for (const m of batch) {
              timeline.analyzedMessageHashes[m.id] = messageContentHash(m);
            }
            timeline.reduced = reduceLedger(timeline);
            timeline.pendingMessageCount = Math.max(0, report.pendingMessages.length - (i + batch.length));
            await persistAndPublish(timeline, userId, false);
            continue;
          }
        }

        busyPhases.set(k, `Extracting ledger events (${Math.min(i + batch.length, eligiblePending.length)}/${eligiblePending.length})…`);
        await sendState(userId, chatId);

        const { events, run } = await extractLedgerEvents({
          userId,
          chatId,
          timeline,
          batch,
          settings,
          fallbackConnectionId,
          signal: ctrl.signal,
        });
        pushRun(userId, run);
        if (!run.ok) {
          timeline.health = "error";
          timeline.error = run.error ?? "Extraction failed.";
          await persistAndPublish(timeline, userId);
          return;
        }
        timeline.events.push(...events);
        for (const msg of batch) {
          timeline.analyzedMessageHashes[msg.id] = messageContentHash(msg);
        }
        timeline.reduced = reduceLedger(timeline);
        timeline.pendingMessageCount = Math.max(0, report.pendingMessages.length - (i + batch.length));
        timeline.revision += 1;
        await persistAndPublish(timeline, userId, false);
      }
    }

    // 2. Scene-boundary-aware chapter sealing.
    if (settings.autoSealChapters || options?.forceSeal) {
      let guard = 0;
      while (guard < 4) {
        ctrl.signal.throwIfAborted();
        const candidate = selectSealCandidate(timeline, messages, settings, { forceManual: Boolean(options?.forceSeal && guard === 0) });
        if (!candidate) break;
        guard += 1;
        busyPhases.set(k, `Sealing chapter (${candidate.messages.length} messages)…`);
        await sendState(userId, chatId);

        const { result, run } = await sealChapterWithController({
          userId,
          chatId,
          timeline,
          candidate,
          settings,
          fallbackConnectionId,
          signal: ctrl.signal,
        });
        pushRun(userId, run);
        if (!run.ok || !result) {
          timeline.health = "error";
          timeline.error = run.error ?? "Chapter sealing failed.";
          await persistAndPublish(timeline, userId);
          return;
        }
        const chapter = buildChapterRecord({
          timeline,
          candidate,
          title: result.title,
          deltaSummary: result.deltaSummary,
          entities: result.entities,
        });
        timeline.chapters.push(chapter);
        timeline.revision += 1;
        bumpCacheEpoch(chatId);
        await persistAndPublish(timeline, userId, false);
        if (options?.forceSeal) break;
      }
    }

    // 3. Arc consolidation (preserving all active verbatim anchors untouched).
    if (settings.autoConsolidateArcs || options?.forceConsolidate) {
      let guard = 0;
      while (guard < 3) {
        ctrl.signal.throwIfAborted();
        const arcCandidate = selectArcCandidate(timeline, settings, { forceManual: Boolean(options?.forceConsolidate && guard === 0) });
        if (!arcCandidate) break;
        guard += 1;
        busyPhases.set(k, `Consolidating ${arcCandidate.chapters.length} chapters into Arc…`);
        await sendState(userId, chatId);

        const { result, run } = await consolidateArcWithController({
          userId,
          chatId,
          timeline,
          candidate: arcCandidate,
          settings,
          fallbackConnectionId,
          signal: ctrl.signal,
        });
        pushRun(userId, run);
        if (!run.ok || !result) {
          timeline.health = "error";
          timeline.error = run.error ?? "Arc consolidation failed.";
          await persistAndPublish(timeline, userId);
          return;
        }
        const arc = buildArcRecord({
          timeline,
          candidate: arcCandidate,
          title: result.title,
          summary: result.summary,
        });
        timeline.arcs.push(arc);
        timeline.revision += 1;
        bumpCacheEpoch(chatId);
        await persistAndPublish(timeline, userId, false);
        if (options?.forceConsolidate) break;
      }
    }

    // 4. Volume consolidation (3rd tier for marathon 1,000+ turn campaigns, preserving active anchors).
    if (settings.autoConsolidateVolumes) {
      let guard = 0;
      while (guard < 2) {
        ctrl.signal.throwIfAborted();
        const volCandidate = selectVolumeCandidate(timeline, settings);
        if (!volCandidate) break;
        guard += 1;
        busyPhases.set(k, `Consolidating ${volCandidate.arcs.length} arcs into Volume…`);
        await sendState(userId, chatId);

        const { result, run } = await consolidateVolumeWithController({
          userId,
          chatId,
          timeline,
          candidate: volCandidate,
          settings,
          fallbackConnectionId,
          signal: ctrl.signal,
        });
        pushRun(userId, run);
        if (!run.ok || !result) {
          timeline.health = "error";
          timeline.error = run.error ?? "Volume consolidation failed.";
          await persistAndPublish(timeline, userId);
          return;
        }
        const volume = buildVolumeRecord({
          timeline,
          candidate: volCandidate,
          title: result.title,
          summary: result.summary,
        });
        timeline.volumes = [...(timeline.volumes ?? []), volume];
        timeline.revision += 1;
        bumpCacheEpoch(chatId);
        await persistAndPublish(timeline, userId, false);
      }
    }

    // 4. Optional semantic embeddings index refresh (best effort).
    if (settings.embeddingsEnabled && hasPermission("embeddings")) {
      busyPhases.set(k, "Refreshing semantic index…");
      await refreshEmbeddingsForTimeline(timeline, settings, userId, ctrl.signal);
    }

    timeline.health = timeline.paused ? "paused" : timeline.pendingMessageCount > 0 ? "waiting" : "ready";
    timeline.error = null;
    await persistAndPublish(timeline, userId);
  } catch (error) {
    if (isAbortError(error)) {
      timeline.health = timeline.paused ? "paused" : "ready";
      await persistAndPublish(timeline, userId);
      return;
    }
    timeline.health = "error";
    timeline.error = error instanceof Error ? error.message : String(error);
    await persistAndPublish(timeline, userId);
  } finally {
    if (abortControllers.get(k) === ctrl) abortControllers.delete(k);
    busyPhases.delete(k);
    await sendState(userId, chatId).catch(() => undefined);
  }
}

async function buildLivePreview(userId: string, chatId: string): Promise<PromptCompilationPreview> {
  const [timeline, settings, rawMessages] = await Promise.all([
    getTimeline(chatId, userId),
    getSettings(userId),
    getChatMessages(chatId),
  ]);
  const transcript = selectTranscriptMessages(rawMessages);
  const simulatedMessages: LlmMessageDTO[] = [
    { role: "system", content: "[Host System Prompt / Character Card]" },
    ...transcript.map((m) => ({
      role: m.role,
      name: m.name,
      content: m.content,
      __isChatHistory: true,
      sourceMessageId: m.id,
      sourceIndexInChat: m.index_in_chat ?? 0,
    })),
  ];
  const externalCast = await readExternalPresentCast(chatId, settings.lumiStateInterop);
  const queryText = transcript.slice(-3).map((m) => m.content).join("\n");
  const queryVector = await embedQueryBestEffort(queryText, timeline, settings, userId);
  const prev = prevCompiledHashesByChat.get(keyFor(userId, chatId));
  const compiled = compilePrompt({
    messages: simulatedMessages,
    timeline,
    settings,
    externalPresentCast: externalCast,
    queryVector,
    previousCompiledMessageHashes: prev?.hashes ?? null,
    previousCompiledMessageTokens: prev?.tokens ?? null,
  });
  lastPreviewByChat.set(keyFor(userId, chatId), compiled.preview);
  return compiled.preview;
}

// Register LumiState v1 contract on shared RPC pool.
spindle.rpcPool.sync(
  "contract.v1",
  {
    schemaVersion: 1,
    protocol: "lumi_state.v1",
    extension: EXTENSION_ID,
    extensionVersion: EXTENSION_VERSION,
    capabilities: [
      "event_sourced_memory",
      "delta_chapters",
      "arc_consolidation",
      "verbatim_anchors",
      "epistemic_secrets",
      "cache_native_two_zone",
      "hash_pinned_forks",
    ],
    endpoints: { state: `${EXTENSION_ID}.state.current` },
    channels: [
      {
        endpoint: `${EXTENSION_ID}.state.current`,
        schema: "lumi_state.snapshot.v1",
        visibility: "public",
        requires: [],
        mode: "sync",
      },
    ],
  },
  { requires: [] },
);
publishRpcState(null);

// Register non-blocking, cache-native prompt interceptor.
spindle.registerInterceptor(async (messages, context) => {
  try {
    const chatId = context.chatId;
    const userId = context.userId || resolveUserId(chatId);
    if (!chatId || !userId) return messages;
    rememberChatUser(chatId, userId);

    const [timeline, settings] = await Promise.all([getTimeline(chatId, userId), getSettings(userId)]);
    if (!timeline.active || timeline.paused) return messages;

    const k = keyFor(userId, chatId);
    const externalCast = await readExternalPresentCast(chatId, settings.lumiStateInterop);
    const tailText = messages
      .filter((m) => m.__isChatHistory || typeof m.sourceMessageId === "string")
      .slice(-3)
      .map((m) => (typeof m.content === "string" ? m.content : ""))
      .join("\n");
    const queryVector = await embedQueryBestEffort(tailText, timeline, settings, userId);
    const prev = prevCompiledHashesByChat.get(k);

    const compiled = compilePrompt({
      messages,
      timeline,
      settings,
      externalPresentCast: externalCast,
      queryVector,
      previousCompiledMessageHashes: prev?.hashes ?? null,
      previousCompiledMessageTokens: prev?.tokens ?? null,
      previousPrefixBoundary: prev?.prefixBoundary ?? null,
    });

    lastPreviewByChat.set(k, compiled.preview);

    if (!context.isDryRun) {
      const isPrefixCacheHit = prev
        ? compiled.previousPrefixPreserved && timeline.cache.lastChronicleSignature === compiled.chronicleSignature
        : false;
      recordCacheTurn(timeline, {
        prefixHash: compiled.preview.prefixHash,
        chronicleSignature: compiled.chronicleSignature,
        prefixChars: prev ? compiled.exactCommonPrefixChars : Math.round(compiled.totalPromptChars * compiled.preview.estimatedCacheRatio),
        totalPromptChars: compiled.totalPromptChars,
        rawHistoryTokens: compiled.preview.rawHistoryTokens,
        compiledChronicleTokens: compiled.preview.compiledChronicleTokens,
        dynamicRecallTokens: compiled.preview.dynamicTokens,
        splicedVolumeCount: compiled.preview.splicedVolumes.length,
        splicedArcCount: compiled.preview.splicedArcs.length,
        splicedChapterCount: compiled.preview.splicedChapters.length,
        verbatimMessageCount: messages.filter((m) => m.__isChatHistory || typeof m.sourceMessageId === "string").length,
        reasonOverride: !prev ? "cold_start" : isPrefixCacheHit ? "cache_hit" : undefined,
      });
      prevCompiledHashesByChat.set(k, {
        hashes: compiled.compiledMessageHashes,
        tokens: compiled.compiledMessageTokens,
        prefixBoundary: compiled.prefixBoundary,
      });
      void saveTimeline(timeline, userId).catch(() => undefined);
    }

    return {
      messages: compiled.messages,
      breakdown: compiled.breakdown,
    };
  } catch (error) {
    spindle.log.warn(`LumiMemory interceptor degraded safely: ${error instanceof Error ? error.message : String(error)}`);
    return messages;
  }
}, INTERCEPTOR_PRIORITY);

const onEvent = spindle.on as unknown as (event: string, handler: (payload: unknown, userId?: string) => void) => () => void;

onEvent("GENERATION_STARTED", (payload, eventUserId) => {
  const chatId = readStr(payload, ["chatId", "chat_id"]);
  const userId = resolveUserId(chatId, eventUserId);
  if (!chatId || !userId) return;
  rememberChatUser(chatId, userId);
  liveGenerationsByChat.add(keyFor(userId, chatId));
  cancelScheduledReconcile(userId, chatId);
});

onEvent("GENERATION_ENDED", (payload, eventUserId) => {
  const chatId = readStr(payload, ["chatId", "chat_id"]);
  const userId = resolveUserId(chatId, eventUserId);
  if (!chatId || !userId) return;
  rememberChatUser(chatId, userId);
  liveGenerationsByChat.delete(keyFor(userId, chatId));
  const error = readStr(payload, ["error"]);
  if (!error) {
    void (async () => {
      const [timeline, settings] = await Promise.all([getTimeline(chatId, userId), getSettings(userId)]);
      if (!timeline.active && settings.autoActivateNewChats) {
        timeline.active = true;
        timeline.health = "ready";
        await persistAndPublish(timeline, userId);
      }
      if (timeline.active) scheduleReconcile(userId, chatId, 200);
    })();
  }
});

onEvent("GENERATION_STOPPED", (payload, eventUserId) => {
  const chatId = readStr(payload, ["chatId", "chat_id"]);
  const userId = resolveUserId(chatId, eventUserId);
  if (!chatId || !userId) return;
  liveGenerationsByChat.delete(keyFor(userId, chatId));
});

for (const evName of ["MESSAGE_EDITED", "MESSAGE_DELETED", "MESSAGE_SWIPED", "SWIPE_EDITED"] as const) {
  onEvent(evName, (payload, eventUserId) => {
    const chatId = readStr(payload, ["chatId", "chat_id"]) ?? readStr(asObject(payload).message, ["chatId", "chat_id"]);
    const userId = resolveUserId(chatId, eventUserId);
    if (!chatId || !userId) return;
    rememberChatUser(chatId, userId);
    scheduleReconcile(userId, chatId, RECONCILE_DEBOUNCE_MS);
  });
}

onEvent("CHAT_FORKED", (payload, eventUserId) => {
  const sourceChatId = readStr(payload, ["sourceChatId", "source_chat_id"]);
  const forkedChatId = readStr(payload, ["forkedChatId", "forked_chat_id"]);
  const userId = resolveUserId(sourceChatId, eventUserId);
  if (!sourceChatId || !forkedChatId || !userId) return;
  rememberChatUser(forkedChatId, userId);
  void enqueue(userId, forkedChatId, async () => {
    const source = await getTimeline(sourceChatId, userId);
    if (!source.active) return;
    const [sourceMsgs, forkMsgs] = await Promise.all([
      getChatMessages(sourceChatId),
      getChatMessages(forkedChatId),
    ]);
    const forked = cloneForkTimeline(source, forkedChatId, sourceMsgs, forkMsgs);
    timelines.set(keyFor(userId, forkedChatId), forked);
    await persistAndPublish(forked, userId, false);
    spindle.log.info(`LumiMemory inherited ${forked.events.length} events and ${forked.chapters.length} chapters into fork ${forkedChatId}.`);
  });
});

onEvent("CHAT_DELETED", (payload, eventUserId) => {
  const chatId = readStr(payload, ["chatId", "chat_id", "id"]);
  const userId = resolveUserId(chatId, eventUserId);
  if (!chatId || !userId) return;
  const k = keyFor(userId, chatId);
  cancelScheduledReconcile(userId, chatId);
  cancelActiveWork(userId, chatId);
  timelines.delete(k);
  lastPreviewByChat.delete(k);
  prevCompiledHashesByChat.delete(k);
  liveGenerationsByChat.delete(k);
  void deleteTimeline(chatId, userId);
});

spindle.permissions.onChanged(() => {
  if (lastFrontendUserId) void sendState(lastFrontendUserId);
});

spindle.onFrontendMessage(async (payload, userId) => {
  lastFrontendUserId = userId;
  const msg = payload as FrontendToBackend;

  if ("activeConnectionId" in msg && (msg.activeConnectionId === null || typeof msg.activeConnectionId === "string")) {
    activeConnectionByUser.set(userId, msg.activeConnectionId?.trim() || null);
  }
  if (msg.type === "connection_context") return;

  try {
    if (msg.type === "ready" || msg.type === "refresh") {
      if (msg.chatId) rememberChatUser(msg.chatId, userId);
      activeChats.set(userId, { chatId: msg.chatId, characterId: msg.characterId });
      const timeline = msg.chatId ? await getTimeline(msg.chatId, userId) : null;
      publishRpcState(timeline);
      await sendState(userId, msg.chatId, msg.characterId);
      if (timeline?.active && hasPermission("chat_mutation")) {
        const raw = await getChatMessages(timeline.chatId).catch(() => []);
        reconcileTimelineWithTranscript(timeline, raw);
        await sendState(userId, msg.chatId, msg.characterId);
      }
      return;
    }

    if (msg.type === "save_settings") {
      const next = await saveSettings(userId, msg.patch);
      settingsCache.set(userId, next);
      await sendState(userId, msg.chatId);
      send({ type: "settings_saved", requestId: msg.requestId, settings: next }, userId);
      send({ type: "notice", tone: "success", message: "LumiMemory settings saved." }, userId);
      return;
    }

    if (msg.type === "test_controller") {
      if (!hasPermission("generation")) throw new Error("Generation permission is required to test the sidecar.");
      const merged = normalizeSettings({ ...(await getSettings(userId)), ...msg.settings });
      const res = await testControllerConnection({
        userId,
        chatId: msg.chatId,
        settings: merged,
        fallbackConnectionId: await resolveFallbackConnectionId(userId, msg.chatId),
      });
      pushRun(userId, {
        id: `run:${Date.now().toString(36)}`,
        operation: "test",
        startedAt: Date.now() - res.durationMs,
        durationMs: res.durationMs,
        ok: res.ok,
        provider: res.provider,
        model: res.model,
        structuredSource: res.ok ? "tool" : "none",
        inputTokens: null,
        summary: res.message,
        error: res.ok ? null : res.message,
      });
      send({ type: "test_controller_result", requestId: msg.requestId, ...res }, userId);
      await sendState(userId, msg.chatId);
      return;
    }

    if (msg.type === "test_decisions") {
      if (!hasPermission("decisions")) throw new Error("Decisions permission is required to test a Decision model.");
      const merged = normalizeSettings({ ...(await getSettings(userId)), ...msg.settings });
      const res = await testDecisionConnection({ userId, settings: merged });
      pushRun(userId, {
        id: `run:${Date.now().toString(36)}`,
        operation: "decision",
        startedAt: Date.now() - res.durationMs,
        durationMs: res.durationMs,
        ok: res.ok,
        provider: null,
        model: res.model,
        structuredSource: res.ok ? "tool" : "none",
        inputTokens: null,
        summary: res.message,
        error: res.ok ? null : res.message,
      });
      send({ type: "test_decisions_result", requestId: msg.requestId, ...res }, userId);
      await sendState(userId);
      return;
    }

    if (msg.type === "preview_prompt") {
      const preview = await buildLivePreview(userId, msg.chatId);
      send({ type: "preview_result", requestId: msg.requestId, preview }, userId);
      return;
    }

    if (msg.type === "export_archive") {
      const timeline = await getTimeline(msg.chatId, userId);
      send({ type: "archive_export", requestId: msg.requestId, archive: makeArchive(timeline) }, userId);
      return;
    }

    if (msg.type === "import_archive") {
      cancelScheduledReconcile(userId, msg.chatId);
      cancelActiveWork(userId, msg.chatId);
      await enqueue(userId, msg.chatId, async () => {
        const parsed = parseArchive(msg.archive);
        const liveMsgs = await getChatMessages(msg.chatId);
        let imported: LedgerTimelineV1;
        if (msg.mode === "checkpoint") {
          imported = parseArchive(msg.archive);
          imported.chatId = msg.chatId;
          imported.active = true;
          imported.paused = false;
          // Lock imported chapters/arcs so they act as a durable checkpoint in a new chat.
          for (const c of imported.chapters) c.locked = true;
          for (const a of imported.arcs) a.locked = true;
          imported.events = [];
          imported.analyzedMessageHashes = {};
          // Promote reduced items into manual overrides so they persist cleanly in the checkpoint.
          const now = Date.now();
          for (const f of Object.values(parsed.reduced.facts)) {
            if (f.status === "active") imported.manualOverrides.push({ id: `cp:${f.id}`, itemKind: "fact", itemId: f.id, op: "upsert", data: { ...f }, updatedAt: now });
          }
          for (const t of Object.values(parsed.reduced.threads)) {
            if (t.status === "open") imported.manualOverrides.push({ id: `cp:${t.id}`, itemKind: "thread", itemId: t.id, op: "upsert", data: { ...t }, updatedAt: now });
          }
          for (const s of Object.values(parsed.reduced.secrets)) {
            if (s.status === "active") imported.manualOverrides.push({ id: `cp:${s.id}`, itemKind: "secret", itemId: s.id, op: "upsert", data: { ...s }, updatedAt: now });
          }
          for (const r of Object.values(parsed.reduced.relations)) {
            if (r.status === "active") imported.manualOverrides.push({ id: `cp:${r.id}`, itemKind: "relation", itemId: r.id, op: "upsert", data: { ...r }, updatedAt: now });
          }
          for (const a of Object.values(parsed.reduced.anchors)) {
            if (a.status === "active") imported.manualOverrides.push({ id: `cp:${a.id}`, itemKind: "anchor", itemId: a.id, op: "upsert", data: { ...a }, updatedAt: now });
          }
          imported.reduced = reduceLedger(imported);
        } else {
          imported = parsed;
          imported.chatId = msg.chatId;
          reconcileTimelineWithTranscript(imported, liveMsgs);
        }
        timelines.set(keyFor(userId, msg.chatId), imported);
        await persistAndPublish(imported, userId);
      });
      send({ type: "notice", tone: "success", message: `LumiMemory ${msg.mode} archive imported.` }, userId);
      return;
    }

    if (msg.type === "export_worldbook") {
      if (!hasPermission("world_books")) throw new Error("World Books permission is required to export a world book.");
      const [timeline, settings] = await Promise.all([getTimeline(msg.chatId, userId), getSettings(userId)]);
      const bookName = msg.name?.trim() || `LumiMemory Chronicle (${msg.chatId.slice(0, 8)})`;
      const book = await spindle.world_books.create(
        { name: bookName, description: `Exported from LumiMemory v${EXTENSION_VERSION}` },
        userId,
      );
      let entryCount = 0;
      for (const vol of [...(timeline.volumes ?? [])].sort((a, b) => a.number - b.number)) {
        await spindle.world_books.entries.create(
          book.id,
          {
            comment: `Volume ${vol.number}: ${vol.title}`,
            key: vol.entities.length > 0 ? vol.entities : [`volume ${vol.number}`],
            content: renderVolumeBlock(vol, settings.chronicleBlockHeader),
            constant: true,
            disabled: false,
            order_value: 50 + vol.number,
          },
          userId,
        );
        entryCount += 1;
      }
      for (const arc of timeline.arcs.filter((a) => !a.consolidatedIntoVolumeId).sort((a, b) => a.number - b.number)) {
        await spindle.world_books.entries.create(
          book.id,
          {
            comment: `Arc ${arc.number}: ${arc.title}`,
            key: arc.entities.length > 0 ? arc.entities : [`arc ${arc.number}`],
            content: renderArcBlock(arc, settings.chronicleBlockHeader),
            constant: true,
            disabled: false,
            order_value: 100 + arc.number,
          },
          userId,
        );
        entryCount += 1;
      }
      for (const chap of timeline.chapters.filter((c) => !c.consolidatedIntoArcId).sort((a, b) => a.number - b.number)) {
        await spindle.world_books.entries.create(
          book.id,
          {
            comment: `Chapter ${chap.number}: ${chap.title}`,
            key: chap.entities.length > 0 ? chap.entities : [`chapter ${chap.number}`],
            content: renderChapterBlock(chap, settings.chronicleBlockHeader),
            constant: true,
            disabled: false,
            order_value: 200 + chap.number,
          },
          userId,
        );
        entryCount += 1;
      }
      for (const anchor of Object.values(timeline.reduced.anchors).filter((a) => a.status === "active")) {
        await spindle.world_books.entries.create(
          book.id,
          {
            comment: `Anchor [${anchor.kind}]: ${anchor.quote.slice(0, 48)}`,
            key: anchor.entities.length > 0 ? anchor.entities : [anchor.kind],
            content: `"${anchor.quote}"${anchor.note ? ` — ${anchor.note}` : ""}`,
            constant: anchor.pinned,
            disabled: false,
            order_value: 300,
          },
          userId,
        );
        entryCount += 1;
      }
      send({ type: "worldbook_exported", requestId: msg.requestId, worldBookId: book.id, worldBookName: book.name, entryCount }, userId);
      send({ type: "notice", tone: "success", message: `Exported ${entryCount} entries to World Book "${book.name}".` }, userId);
      return;
    }

    // Chat-scoped mutations below.
    const chatId = msg.chatId;
    rememberChatUser(chatId, userId);

    if (msg.type === "activate") {
      await enqueue(userId, chatId, async () => {
        const timeline = await getTimeline(chatId, userId);
        timeline.active = true;
        timeline.paused = false;
        timeline.health = "ready";
        timeline.error = null;
        await persistAndPublish(timeline, userId);
      });
      scheduleReconcile(userId, chatId, 50, true);
      return;
    }

    if (msg.type === "deactivate") {
      cancelScheduledReconcile(userId, chatId);
      cancelActiveWork(userId, chatId);
      await enqueue(userId, chatId, async () => {
        const timeline = await getTimeline(chatId, userId);
        timeline.active = false;
        timeline.health = "inactive";
        await persistAndPublish(timeline, userId);
      });
      return;
    }

    if (msg.type === "pause") {
      if (msg.paused) {
        cancelScheduledReconcile(userId, chatId);
        cancelActiveWork(userId, chatId);
      }
      await enqueue(userId, chatId, async () => {
        const timeline = await getTimeline(chatId, userId);
        timeline.paused = msg.paused;
        timeline.health = msg.paused ? "paused" : "ready";
        await persistAndPublish(timeline, userId);
      });
      if (!msg.paused) scheduleReconcile(userId, chatId, 50);
      return;
    }

    if (msg.type === "clear_error") {
      await enqueue(userId, chatId, async () => {
        const timeline = await getTimeline(chatId, userId);
        timeline.error = null;
        if (timeline.health === "error") {
          timeline.health = timeline.paused
            ? "paused"
            : timeline.pendingMessageCount > 0
              ? "waiting"
              : "ready";
        }
        await persistAndPublish(timeline, userId);
      });
      return;
    }

    if (msg.type === "set_update_policy") {
      await enqueue(userId, chatId, async () => {
        const timeline = await getTimeline(chatId, userId);
        timeline.updateMode = msg.mode;
        timeline.updateLagTurns = msg.mode === "lagged" ? Math.max(1, Math.floor(msg.lagTurns ?? 1)) : 0;
        await persistAndPublish(timeline, userId);
      });
      return;
    }

    if (msg.type === "sync_now") {
      cancelScheduledReconcile(userId, chatId);
      cancelActiveWork(userId, chatId);
      await enqueue(userId, chatId, () => reconcileChat(userId, chatId, { forceSync: true }));
      return;
    }

    if (msg.type === "rebuild") {
      cancelScheduledReconcile(userId, chatId);
      cancelActiveWork(userId, chatId);
      await enqueue(userId, chatId, () => reconcileChat(userId, chatId, { forceSync: true, rebuild: true }));
      return;
    }

    if (msg.type === "seal_chapter_now") {
      cancelScheduledReconcile(userId, chatId);
      cancelActiveWork(userId, chatId);
      await enqueue(userId, chatId, () => reconcileChat(userId, chatId, { forceSeal: true }));
      return;
    }

    if (msg.type === "consolidate_arc_now") {
      cancelScheduledReconcile(userId, chatId);
      cancelActiveWork(userId, chatId);
      await enqueue(userId, chatId, () => reconcileChat(userId, chatId, { forceConsolidate: true }));
      return;
    }

    await enqueue(userId, chatId, async () => {
      const timeline = await getTimeline(chatId, userId);
      if (msg.type === "edit_chapter") {
        const ch = timeline.chapters.find((c) => c.id === msg.chapterId);
        if (!ch) throw new Error("Chapter not found.");
        ch.title = msg.title.trim() || ch.title;
        ch.deltaSummary = msg.deltaSummary.trim() || ch.deltaSummary;
        ch.locked = msg.locked;
        ch.updatedAt = Date.now();
        timeline.revision += 1;
      } else if (msg.type === "delete_chapter") {
        timeline.chapters = timeline.chapters.filter((c) => c.id !== msg.chapterId);
        timeline.revision += 1;
      } else if (msg.type === "edit_arc") {
        const arc = timeline.arcs.find((a) => a.id === msg.arcId);
        if (!arc) throw new Error("Arc not found.");
        arc.title = msg.title.trim() || arc.title;
        arc.summary = msg.summary.trim() || arc.summary;
        arc.locked = msg.locked;
        arc.updatedAt = Date.now();
        timeline.revision += 1;
      } else if (msg.type === "delete_arc") {
        timeline.arcs = timeline.arcs.filter((a) => a.id !== msg.arcId);
        for (const ch of timeline.chapters) {
          if (ch.consolidatedIntoArcId === msg.arcId) ch.consolidatedIntoArcId = null;
        }
        timeline.revision += 1;
      } else if (msg.type === "upsert_item") {
        const itemId = msg.itemId?.trim() || `${msg.itemKind}:manual:${Date.now().toString(36)}`;
        recordManualOverride(timeline, msg.itemKind, itemId, msg.itemId ? "patch" : "upsert", msg.data);
      } else if (msg.type === "toggle_item_flag") {
        const collection =
          msg.itemKind === "fact"
            ? timeline.reduced.facts
            : msg.itemKind === "thread"
              ? timeline.reduced.threads
              : msg.itemKind === "secret"
                ? timeline.reduced.secrets
                : msg.itemKind === "relation"
                  ? timeline.reduced.relations
                  : timeline.reduced.anchors;
        const current = collection[msg.itemId];
        if (!current) throw new Error("Item not found.");
        recordManualOverride(timeline, msg.itemKind, msg.itemId, "patch", { [msg.field]: !current[msg.field] });
      } else if (msg.type === "set_item_status") {
        recordManualOverride(timeline, msg.itemKind, msg.itemId, "patch", { status: msg.status, locked: true });
      } else if (msg.type === "delete_item") {
        recordManualOverride(timeline, msg.itemKind, msg.itemId, "delete", {});
      } else if (msg.type === "update_scene") {
        timeline.reduced.scene = {
          ...timeline.reduced.scene,
          location: msg.location.trim(),
          timeCue: msg.timeCue.trim(),
          presentCast: msg.presentCast.map((s) => s.trim()).filter(Boolean),
          mood: msg.mood.trim(),
          updatedAt: Date.now(),
        };
        timeline.revision += 1;
      }
      await persistAndPublish(timeline, userId);
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    if ("requestId" in msg && typeof msg.requestId === "string") {
      send({ type: "request_error", requestId: msg.requestId, message: detail }, userId);
    } else {
      send({ type: "error", message: detail }, userId);
    }
    spindle.log.warn(`LumiMemory frontend action failed: ${detail}`);
  }
});

spindle.log.info(`LumiMemory v${EXTENSION_VERSION} loaded — cache-native event-sourced chronicle ready.`);
