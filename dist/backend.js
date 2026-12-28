// src/types.ts
var EXTENSION_ID = "lumi_memory";
var EXTENSION_VERSION = "1.0.0";
var SCHEMA_VERSION = 1;

// src/engine.ts
var DEFAULT_SETTINGS = {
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
  lumiStateInterop: true,
  decisionsEnabled: false,
  decisionConnectionId: null,
  decisionModel: "",
  decisionConfidenceFloor: 0.65,
  decisionSceneBreaks: true,
  decisionSkipFiller: true,
  chronicleBlockHeader: "[Chronicle Archive]",
  dynamicBlockHeader: "[Active Story Memory]"
};
function stableHash(input) {
  let h1 = 2166136261;
  let h2 = 2654435769;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 16777619);
    h2 ^= c + ((i & 255) << 1);
    h2 = Math.imul(h2, 2246822507);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const hex2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${hex1}${hex2}:${input.length}`;
}
function messageContentHash(message) {
  const normalized = `${message.role}|${(message.name ?? "").trim()}|${message.content.trim()}`;
  return stableHash(normalized);
}
function estimateTokens(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}
function uniqueStrings(values) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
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
function normalizeNameKey(value) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}
function sortMessages(messages) {
  return [...messages].sort((a, b) => {
    const idxA = a.index_in_chat ?? 0;
    const idxB = b.index_in_chat ?? 0;
    if (idxA !== idxB) return idxA - idxB;
    return a.id.localeCompare(b.id);
  });
}
function selectTranscriptMessages(messages) {
  return sortMessages(messages).filter(
    (msg) => (msg.role === "user" || msg.role === "assistant") && msg.content.trim().length > 0 && !msg.is_hidden
  );
}
function clampNumber(value, fallback, min, max) {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}
function normalizeSettings(input) {
  const raw = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const minChapter = Math.round(clampNumber(raw.minChapterMessages, DEFAULT_SETTINGS.minChapterMessages, 4, 80));
  const maxChapter = Math.max(
    minChapter,
    Math.round(clampNumber(raw.maxChapterMessages, DEFAULT_SETTINGS.maxChapterMessages, 4, 120))
  );
  const placement = raw.injectionPlacement === "late_tail" || raw.injectionPlacement === "before_verbatim" || raw.injectionPlacement === "system_top" ? raw.injectionPlacement : DEFAULT_SETTINGS.injectionPlacement;
  return {
    controllerConnectionId: typeof raw.controllerConnectionId === "string" && raw.controllerConnectionId.trim() ? raw.controllerConnectionId.trim() : null,
    controllerModel: typeof raw.controllerModel === "string" ? raw.controllerModel.trim() : "",
    controllerTemperature: clampNumber(raw.controllerTemperature, DEFAULT_SETTINGS.controllerTemperature, 0, 1.5),
    controllerTimeoutSeconds: Math.round(clampNumber(raw.controllerTimeoutSeconds, DEFAULT_SETTINGS.controllerTimeoutSeconds, 15, 300)),
    controllerRequestsPerMinute: Math.round(clampNumber(raw.controllerRequestsPerMinute, DEFAULT_SETTINGS.controllerRequestsPerMinute, 0, 120)),
    disableControllerReasoning: typeof raw.disableControllerReasoning === "boolean" ? raw.disableControllerReasoning : DEFAULT_SETTINGS.disableControllerReasoning,
    autoActivateNewChats: typeof raw.autoActivateNewChats === "boolean" ? raw.autoActivateNewChats : DEFAULT_SETTINGS.autoActivateNewChats,
    autoExtractEvents: typeof raw.autoExtractEvents === "boolean" ? raw.autoExtractEvents : DEFAULT_SETTINGS.autoExtractEvents,
    autoSealChapters: typeof raw.autoSealChapters === "boolean" ? raw.autoSealChapters : DEFAULT_SETTINGS.autoSealChapters,
    autoConsolidateArcs: typeof raw.autoConsolidateArcs === "boolean" ? raw.autoConsolidateArcs : DEFAULT_SETTINGS.autoConsolidateArcs,
    autoConsolidateVolumes: typeof raw.autoConsolidateVolumes === "boolean" ? raw.autoConsolidateVolumes : DEFAULT_SETTINGS.autoConsolidateVolumes,
    extractionBatchSize: Math.round(clampNumber(raw.extractionBatchSize, DEFAULT_SETTINGS.extractionBatchSize, 2, 20)),
    verbatimTailMessages: Math.round(clampNumber(raw.verbatimTailMessages, DEFAULT_SETTINGS.verbatimTailMessages, 2, 80)),
    minChapterMessages: minChapter,
    maxChapterMessages: maxChapter,
    sealOnSceneShifts: typeof raw.sealOnSceneShifts === "boolean" ? raw.sealOnSceneShifts : DEFAULT_SETTINGS.sealOnSceneShifts,
    chaptersPerArc: Math.round(clampNumber(raw.chaptersPerArc, DEFAULT_SETTINGS.chaptersPerArc, 2, 16)),
    arcsPerVolume: Math.round(clampNumber(raw.arcsPerVolume, DEFAULT_SETTINGS.arcsPerVolume, 2, 12)),
    chronicleRole: raw.chronicleRole === "system" || raw.chronicleRole === "assistant" || raw.chronicleRole === "user" ? raw.chronicleRole : DEFAULT_SETTINGS.chronicleRole,
    injectionPlacement: placement,
    lateTailDepth: Math.round(clampNumber(raw.lateTailDepth, DEFAULT_SETTINGS.lateTailDepth, 1, 10)),
    dynamicTokenBudget: Math.round(clampNumber(raw.dynamicTokenBudget, DEFAULT_SETTINGS.dynamicTokenBudget, 300, 8e3)),
    maxFactsInRecall: Math.round(clampNumber(raw.maxFactsInRecall, DEFAULT_SETTINGS.maxFactsInRecall, 2, 50)),
    maxThreadsInRecall: Math.round(clampNumber(raw.maxThreadsInRecall, DEFAULT_SETTINGS.maxThreadsInRecall, 1, 30)),
    maxRelationsInRecall: Math.round(clampNumber(raw.maxRelationsInRecall, DEFAULT_SETTINGS.maxRelationsInRecall, 1, 30)),
    maxAnchorsInRecall: Math.round(clampNumber(raw.maxAnchorsInRecall, DEFAULT_SETTINGS.maxAnchorsInRecall, 1, 30)),
    epistemicStrictMode: typeof raw.epistemicStrictMode === "boolean" ? raw.epistemicStrictMode : DEFAULT_SETTINGS.epistemicStrictMode,
    embeddingsEnabled: typeof raw.embeddingsEnabled === "boolean" ? raw.embeddingsEnabled : DEFAULT_SETTINGS.embeddingsEnabled,
    lumiStateInterop: typeof raw.lumiStateInterop === "boolean" ? raw.lumiStateInterop : DEFAULT_SETTINGS.lumiStateInterop,
    decisionsEnabled: typeof raw.decisionsEnabled === "boolean" ? raw.decisionsEnabled : DEFAULT_SETTINGS.decisionsEnabled,
    decisionConnectionId: typeof raw.decisionConnectionId === "string" && raw.decisionConnectionId.trim() ? raw.decisionConnectionId.trim() : null,
    decisionModel: typeof raw.decisionModel === "string" ? raw.decisionModel.trim() : "",
    decisionConfidenceFloor: clampNumber(raw.decisionConfidenceFloor, DEFAULT_SETTINGS.decisionConfidenceFloor, 0.5, 0.95),
    decisionSceneBreaks: typeof raw.decisionSceneBreaks === "boolean" ? raw.decisionSceneBreaks : DEFAULT_SETTINGS.decisionSceneBreaks,
    decisionSkipFiller: typeof raw.decisionSkipFiller === "boolean" ? raw.decisionSkipFiller : DEFAULT_SETTINGS.decisionSkipFiller,
    chronicleBlockHeader: typeof raw.chronicleBlockHeader === "string" && raw.chronicleBlockHeader.trim() ? raw.chronicleBlockHeader.trim() : DEFAULT_SETTINGS.chronicleBlockHeader,
    dynamicBlockHeader: typeof raw.dynamicBlockHeader === "string" && raw.dynamicBlockHeader.trim() ? raw.dynamicBlockHeader.trim() : DEFAULT_SETTINGS.dynamicBlockHeader
  };
}
function createEmptyScene() {
  return {
    location: "",
    timeCue: "",
    presentCast: [],
    mood: "",
    updatedAt: 0,
    sourceMessageId: null,
    sourceMessageIndex: -1
  };
}
function createEmptyReducedState() {
  return {
    facts: {},
    threads: {},
    secrets: {},
    relations: {},
    anchors: {},
    scene: createEmptyScene(),
    invalidatedEventCount: 0,
    activeEventCount: 0
  };
}
function createEmptyCacheSummary() {
  return {
    totalTurns: 0,
    cacheHits: 0,
    hitRate: 0,
    lastPrefixHash: null,
    lastChronicleSignature: null,
    lastTurn: null,
    recentTurns: []
  };
}
function createTimeline(chatId) {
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
    updatedAt: now
  };
}
function normalizeTimeline(input, chatId) {
  const base = createTimeline(chatId);
  if (!input || typeof input !== "object" || Array.isArray(input)) return base;
  const raw = input;
  const timeline = {
    ...base,
    chatId,
    active: Boolean(raw.active),
    paused: Boolean(raw.paused),
    revision: typeof raw.revision === "number" && Number.isFinite(raw.revision) ? Math.max(0, Math.floor(raw.revision)) : 0,
    updateMode: raw.updateMode === "immediate" || raw.updateMode === "lagged" || raw.updateMode === "windowed" || raw.updateMode === "manual" ? raw.updateMode : "immediate",
    updateLagTurns: typeof raw.updateLagTurns === "number" && Number.isFinite(raw.updateLagTurns) ? Math.max(0, Math.floor(raw.updateLagTurns)) : 0,
    events: Array.isArray(raw.events) ? raw.events : [],
    manualOverrides: Array.isArray(raw.manualOverrides) ? raw.manualOverrides : [],
    analyzedMessageHashes: raw.analyzedMessageHashes && typeof raw.analyzedMessageHashes === "object" && !Array.isArray(raw.analyzedMessageHashes) ? { ...raw.analyzedMessageHashes } : {},
    chapters: Array.isArray(raw.chapters) ? raw.chapters : [],
    arcs: Array.isArray(raw.arcs) ? raw.arcs.map((arc) => ({
      ...arc,
      consolidatedIntoVolumeId: arc.consolidatedIntoVolumeId ?? null
    })) : [],
    volumes: Array.isArray(raw.volumes) ? raw.volumes : [],
    embeddings: raw.embeddings && typeof raw.embeddings === "object" && !Array.isArray(raw.embeddings) ? { ...raw.embeddings } : {},
    cache: raw.cache && typeof raw.cache === "object" && !Array.isArray(raw.cache) ? { ...createEmptyCacheSummary(), ...raw.cache } : createEmptyCacheSummary(),
    health: raw.health === "inactive" || raw.health === "ready" || raw.health === "working" || raw.health === "waiting" || raw.health === "paused" || raw.health === "error" ? raw.health : raw.active ? raw.paused ? "paused" : "ready" : "inactive",
    error: typeof raw.error === "string" ? raw.error : null,
    pendingMessageCount: typeof raw.pendingMessageCount === "number" && Number.isFinite(raw.pendingMessageCount) ? Math.max(0, Math.floor(raw.pendingMessageCount)) : 0,
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : base.createdAt,
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : base.updatedAt
  };
  timeline.reduced = reduceLedger(timeline);
  return timeline;
}
function asStr(value, fallback = "") {
  return typeof value === "string" ? value.trim() : fallback;
}
function asStrArr(value) {
  return Array.isArray(value) ? uniqueStrings(value.filter((v) => typeof v === "string")) : [];
}
function asFalseBeliefs(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item;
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
function validFactCategory(value) {
  if (value === "world" || value === "character" || value === "event" || value === "object" || value === "location" || value === "rule") {
    return value;
  }
  return "event";
}
function validUrgency(value) {
  return value === "low" || value === "medium" || value === "high" ? value : "medium";
}
function validAnchorKind(value) {
  if (value === "vow" || value === "nickname" || value === "injury" || value === "item" || value === "hook" || value === "quote") {
    return value;
  }
  return "quote";
}
function cloneEvidence(ref) {
  if (!ref) return null;
  return {
    messageId: ref.messageId,
    messageIndex: ref.messageIndex,
    contentHash: ref.contentHash,
    excerpt: ref.excerpt
  };
}
function reduceLedger(timeline, activeHashes) {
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
function applyEventToState(state, event) {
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
        updatedAt: ts
      };
      return;
    }
    case "supersede_fact": {
      const oldId = event.targetId ?? asStr(p.targetId);
      const newText = asStr(p.text);
      const newId = asStr(p.newId) || `fact:${event.id}`;
      const existing = oldId ? state.facts[oldId] : void 0;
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
          entities: asStrArr(p.entities).length > 0 ? asStrArr(p.entities) : [...existing?.entities ?? []],
          status: "active",
          supersededBy: null,
          confidence: clampNumber(p.confidence, existing?.confidence ?? 0.85, 0, 1),
          pinned: existing?.pinned ?? false,
          locked: false,
          manual: false,
          evidence: ev,
          createdAt: ts,
          updatedAt: ts
        };
      }
      return;
    }
    case "retract_fact": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.facts[targetId] : void 0;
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
        updatedAt: ts
      };
      return;
    }
    case "update_thread": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.threads[targetId] : void 0;
      if (!existing || existing.locked) return;
      const nextTitle = asStr(p.title);
      const nextSummary = asStr(p.summary);
      if (nextTitle) existing.title = nextTitle;
      if (nextSummary) existing.summary = nextSummary;
      const ents = asStrArr(p.entities);
      if (ents.length > 0) existing.entities = uniqueStrings([...existing.entities, ...ents]);
      if (p.urgency !== void 0) existing.urgency = validUrgency(p.urgency);
      existing.evidence = ev;
      existing.updatedAt = ts;
      return;
    }
    case "resolve_thread":
    case "abandon_thread": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.threads[targetId] : void 0;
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
      const knownBy = uniqueStrings([...existing?.knownBy ?? [], ...asStrArr(p.knownBy)]);
      const knownKeys = new Set(knownBy.map(normalizeNameKey));
      const concealedFrom = uniqueStrings([...existing?.concealedFrom ?? [], ...asStrArr(p.concealedFrom)]).filter(
        (name) => !knownKeys.has(normalizeNameKey(name))
      );
      const falseBeliefs = [
        ...(existing?.falseBeliefs ?? []).filter((fb) => !knownKeys.has(normalizeNameKey(fb.actor))),
        ...asFalseBeliefs(p.falseBeliefs)
      ];
      state.secrets[id] = {
        id,
        summary,
        entities: uniqueStrings([...existing?.entities ?? [], ...asStrArr(p.entities), ...knownBy, ...concealedFrom]),
        knownBy,
        concealedFrom,
        falseBeliefs,
        status: existing?.status === "revealed" ? "revealed" : "active",
        pinned: existing?.pinned ?? false,
        locked: false,
        manual: false,
        evidence: ev,
        createdAt: existing?.createdAt ?? ts,
        updatedAt: ts
      };
      return;
    }
    case "reveal_secret": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.secrets[targetId] : void 0;
      if (!existing || existing.locked) return;
      const newlyInformed = asStrArr(p.revealedTo ?? p.knownBy);
      const revealedAll = Boolean(p.revealedToAll);
      if (newlyInformed.length > 0) {
        existing.knownBy = uniqueStrings([...existing.knownBy, ...newlyInformed]);
        const knownKeys = new Set(existing.knownBy.map(normalizeNameKey));
        existing.concealedFrom = existing.concealedFrom.filter((name) => !knownKeys.has(normalizeNameKey(name)));
        existing.falseBeliefs = existing.falseBeliefs.filter((fb) => !knownKeys.has(normalizeNameKey(fb.actor)));
      }
      if (revealedAll || existing.concealedFrom.length === 0 && newlyInformed.length > 0 && Boolean(p.markRevealed)) {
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
        updatedAt: ts
      };
      return;
    }
    case "add_anchor": {
      const id = asStr(p.id) || event.targetId || `anchor:${event.id}`;
      const quote = asStr(p.quote);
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
        updatedAt: ts
      };
      return;
    }
    case "resolve_anchor": {
      const targetId = event.targetId ?? asStr(p.targetId);
      const existing = targetId ? state.anchors[targetId] : void 0;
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
function applyManualOverride(state, override) {
  const { itemKind, itemId, op, data, updatedAt } = override;
  if (itemKind === "fact") {
    if (op === "delete") {
      delete state.facts[itemId];
      return;
    }
    const existing = state.facts[itemId];
    const next = existing ? { ...existing } : {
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
      updatedAt
    };
    if (typeof data.text === "string" && data.text.trim()) next.text = data.text.trim();
    if (data.category !== void 0) next.category = validFactCategory(data.category);
    if (Array.isArray(data.entities)) next.entities = asStrArr(data.entities);
    if (data.status === "active" || data.status === "superseded" || data.status === "retracted") {
      next.status = data.status;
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
    const next = existing ? { ...existing } : {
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
      updatedAt
    };
    if (typeof data.title === "string" && data.title.trim()) next.title = data.title.trim();
    if (typeof data.summary === "string" && data.summary.trim()) next.summary = data.summary.trim();
    if (Array.isArray(data.entities)) next.entities = asStrArr(data.entities);
    if (data.status === "open" || data.status === "resolved" || data.status === "abandoned") {
      next.status = data.status;
    }
    if (data.urgency !== void 0) next.urgency = validUrgency(data.urgency);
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
    const next = existing ? { ...existing } : {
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
      updatedAt
    };
    if (typeof data.summary === "string" && data.summary.trim()) next.summary = data.summary.trim();
    if (Array.isArray(data.entities)) next.entities = asStrArr(data.entities);
    if (Array.isArray(data.knownBy)) next.knownBy = asStrArr(data.knownBy);
    if (Array.isArray(data.concealedFrom)) next.concealedFrom = asStrArr(data.concealedFrom);
    if (Array.isArray(data.falseBeliefs)) next.falseBeliefs = asFalseBeliefs(data.falseBeliefs);
    if (data.status === "active" || data.status === "revealed" || data.status === "obsolete") {
      next.status = data.status;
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
    const next = existing ? { ...existing } : {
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
      updatedAt
    };
    if (typeof data.from === "string" && data.from.trim()) next.from = data.from.trim();
    if (typeof data.to === "string" && data.to.trim()) next.to = data.to.trim();
    if (typeof data.stance === "string" && data.stance.trim()) next.stance = data.stance.trim();
    if (typeof data.summary === "string" && data.summary.trim()) next.summary = data.summary.trim();
    if (data.status === "active" || data.status === "ended") next.status = data.status;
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
    const next = existing ? { ...existing } : {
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
      updatedAt
    };
    if (data.kind !== void 0) next.kind = validAnchorKind(data.kind);
    if (typeof data.quote === "string" && data.quote.trim()) next.quote = data.quote.trim();
    if (typeof data.note === "string") next.note = data.note.trim();
    if (Array.isArray(data.entities)) next.entities = asStrArr(data.entities);
    if (data.status === "active" || data.status === "resolved") next.status = data.status;
    if (typeof data.pinned === "boolean") next.pinned = data.pinned;
    if (typeof data.locked === "boolean") next.locked = data.locked;
    if (op === "upsert") next.manual = true;
    next.updatedAt = updatedAt;
    if (next.quote) state.anchors[itemId] = next;
  }
}
function reconcileTimelineWithTranscript(timeline, rawMessages) {
  const transcript = selectTranscriptMessages(rawMessages);
  const activeHashes = /* @__PURE__ */ new Map();
  const activeIndices = /* @__PURE__ */ new Map();
  for (const msg of transcript) {
    activeHashes.set(msg.id, messageContentHash(msg));
    activeIndices.set(msg.id, msg.index_in_chat ?? 0);
  }
  let firstDivergenceIndex = null;
  for (const [msgId, oldHash] of Object.entries(timeline.analyzedMessageHashes)) {
    const liveHash = activeHashes.get(msgId);
    if (!liveHash || liveHash !== oldHash) {
      const idx = activeIndices.get(msgId);
      if (idx !== void 0 && (firstDivergenceIndex === null || idx < firstDivergenceIndex)) {
        firstDivergenceIndex = idx;
      }
      delete timeline.analyzedMessageHashes[msgId];
    }
  }
  const invalidatedEventIds = [];
  timeline.events = timeline.events.filter((ev) => {
    const liveHash = activeHashes.get(ev.evidence.messageId);
    const matches = liveHash !== void 0 && liveHash === ev.evidence.contentHash;
    if (!matches) {
      invalidatedEventIds.push(ev.id);
      if (firstDivergenceIndex === null || ev.evidence.messageIndex < firstDivergenceIndex) {
        firstDivergenceIndex = ev.evidence.messageIndex;
      }
      return false;
    }
    const liveIndex = activeIndices.get(ev.evidence.messageId);
    if (liveIndex !== void 0) ev.evidence.messageIndex = liveIndex;
    return true;
  });
  const invalidatedChapterIds = [];
  const invalidatedChapterSet = /* @__PURE__ */ new Set();
  timeline.chapters = timeline.chapters.filter((chapter) => {
    if (chapter.locked) return true;
    const intact = chapter.sourceMessageIds.every((id) => {
      const liveHash = activeHashes.get(id);
      const expected = chapter.sourceFingerprints[id];
      return liveHash !== void 0 && expected !== void 0 && liveHash === expected;
    });
    if (!intact) {
      invalidatedChapterIds.push(chapter.id);
      invalidatedChapterSet.add(chapter.id);
      return false;
    }
    return true;
  });
  const invalidatedArcIds = [];
  if (invalidatedChapterSet.size > 0) {
    const invalidatedArcSet = /* @__PURE__ */ new Set();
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
    const survivingArcIds = new Set(timeline.arcs.map((a) => a.id));
    for (const chapter of timeline.chapters) {
      if (chapter.consolidatedIntoArcId && !survivingArcIds.has(chapter.consolidatedIntoArcId)) {
        chapter.consolidatedIntoArcId = null;
      }
    }
  }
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
    firstDivergenceIndex
  };
}
function recordManualOverride(timeline, itemKind, itemId, op, data) {
  const now = Date.now();
  const existingIdx = timeline.manualOverrides.findIndex(
    (entry) => entry.itemKind === itemKind && entry.itemId === itemId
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
      updatedAt: now
    };
  } else {
    timeline.manualOverrides.push({
      id: `ov:${now}:${Math.random().toString(36).slice(2, 8)}`,
      itemKind,
      itemId,
      op,
      data,
      updatedAt: now
    });
  }
  timeline.reduced = reduceLedger(timeline);
  timeline.revision += 1;
  timeline.updatedAt = now;
}
function recordCacheTurn(timeline, input) {
  const prevHash = timeline.cache.lastPrefixHash;
  const prevSig = timeline.cache.lastChronicleSignature;
  const volCount = input.splicedVolumeCount ?? 0;
  let reason;
  if (input.reasonOverride) {
    reason = input.reasonOverride;
  } else if (!prevHash) {
    reason = "cold_start";
  } else if (prevHash === input.prefixHash) {
    reason = "cache_hit";
  } else if (prevSig && prevSig !== input.chronicleSignature) {
    reason = volCount > (timeline.cache.lastTurn?.splicedVolumeCount ?? 0) ? "volume_consolidated" : input.splicedArcCount > (timeline.cache.lastTurn?.splicedArcCount ?? 0) ? "arc_consolidated" : "chapter_sealed";
  } else {
    reason = "prefix_changed";
  }
  const cachedPrefixRatio = reason === "cache_hit" && input.totalPromptChars > 0 ? Math.min(1, Math.max(0, input.prefixChars / input.totalPromptChars)) : 0;
  const compressionRatio = input.rawHistoryTokens > 0 ? Math.max(0, 1 - (input.compiledChronicleTokens + input.dynamicRecallTokens) / input.rawHistoryTokens) : 0;
  const turn = {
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
    verbatimMessageCount: input.verbatimMessageCount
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
function cloneForkTimeline(source, forkedChatId, sourceMessages, forkMessages) {
  const sourceIndexById = new Map(sourceMessages.map((m) => [m.id, m.index_in_chat ?? 0]));
  const forkByIndex = new Map(forkMessages.map((m) => [m.index_in_chat ?? 0, m]));
  const idMap = /* @__PURE__ */ new Map();
  for (const [srcId, idx] of sourceIndexById) {
    const target = forkByIndex.get(idx);
    if (target) idMap.set(srcId, target);
  }
  const copy = JSON.parse(JSON.stringify(source));
  copy.chatId = forkedChatId;
  copy.revision = 0;
  copy.updatedAt = Date.now();
  copy.cache = createEmptyCacheSummary();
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
          messageIndex: target.index_in_chat ?? ev.evidence.messageIndex
        }
      }
    ];
  });
  const nextHashes = {};
  for (const [srcId, hash] of Object.entries(copy.analyzedMessageHashes)) {
    const target = idMap.get(srcId);
    if (target && messageContentHash(target) === hash) {
      nextHashes[target.id] = hash;
    }
  }
  copy.analyzedMessageHashes = nextHashes;
  const survivingChapterIds = /* @__PURE__ */ new Set();
  copy.chapters = copy.chapters.flatMap((chapter) => {
    const mappedIds = [];
    const mappedFingerprints = {};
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
        sourceFingerprints: mappedFingerprints
      }
    ];
  });
  copy.arcs = copy.arcs.flatMap((arc) => {
    if (!arc.chapterIds.every((cid) => survivingChapterIds.has(cid))) return [];
    const mappedSources = arc.sourceMessageIds.map((srcId) => idMap.get(srcId)?.id).filter((id) => Boolean(id));
    return [{ ...arc, sourceMessageIds: mappedSources }];
  });
  const survivingArcIds = new Set(copy.arcs.map((a) => a.id));
  copy.volumes = (copy.volumes ?? []).flatMap((vol) => {
    if (!vol.arcIds.every((aid) => survivingArcIds.has(aid))) return [];
    const mappedSources = vol.sourceMessageIds.map((srcId) => idMap.get(srcId)?.id).filter((id) => Boolean(id));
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
function makeArchive(timeline) {
  return {
    format: "lumi_memory.archive.v1",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    sourceChatId: timeline.chatId,
    timeline: JSON.parse(JSON.stringify(timeline))
  };
}
function parseArchive(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid LumiMemory archive.");
  }
  const obj = input;
  if (obj.format !== "lumi_memory.archive.v1" || obj.schemaVersion !== SCHEMA_VERSION) {
    throw new Error("Unsupported LumiMemory archive format.");
  }
  const sourceChatId = typeof obj.sourceChatId === "string" ? obj.sourceChatId.trim() : "";
  if (!sourceChatId || !obj.timeline || typeof obj.timeline !== "object") {
    throw new Error("Incomplete LumiMemory archive.");
  }
  return normalizeTimeline(obj.timeline, sourceChatId);
}

// src/chapters.ts
function coveredMessageIdSet(timeline) {
  const covered = /* @__PURE__ */ new Set();
  for (const vol of timeline.volumes ?? []) {
    for (const id of vol.sourceMessageIds) covered.add(id);
  }
  for (const arc of timeline.arcs) {
    for (const id of arc.sourceMessageIds) covered.add(id);
  }
  for (const chapter of timeline.chapters) {
    for (const id of chapter.sourceMessageIds) covered.add(id);
  }
  return covered;
}
function unconsolidatedArcs(timeline) {
  return timeline.arcs.filter((arc) => !arc.consolidatedIntoVolumeId).sort((a, b) => a.number - b.number);
}
function unconsolidatedChapters(timeline) {
  return timeline.chapters.filter((chapter) => !chapter.consolidatedIntoArcId).sort((a, b) => a.number - b.number);
}
function selectSealCandidate(timeline, rawMessages, settings, options) {
  const transcript = selectTranscriptMessages(rawMessages);
  const covered = coveredMessageIdSet(timeline);
  const uncovered = transcript.filter((msg) => !covered.has(msg.id));
  const tailSize = options?.forceManual ? Math.min(2, settings.verbatimTailMessages) : settings.verbatimTailMessages;
  const eligibleCount = uncovered.length - tailSize;
  if (eligibleCount <= 0) return null;
  const eligible = uncovered.slice(0, eligibleCount);
  if (!options?.forceManual && eligible.length < settings.minChapterMessages) {
    return null;
  }
  if (options?.forceManual) {
    const slice = eligible.slice(0, Math.min(eligible.length, settings.maxChapterMessages));
    if (slice.length === 0) return null;
    return {
      messages: slice,
      sealReason: "manual",
      startMessageIndex: slice[0].index_in_chat ?? 0,
      endMessageIndex: slice[slice.length - 1].index_in_chat ?? 0
    };
  }
  const sceneShiftIds = settings.sealOnSceneShifts ? new Set(timeline.events.filter((ev) => ev.kind === "scene_shift").map((ev) => ev.evidence.messageId)) : /* @__PURE__ */ new Set();
  const maxIndex = Math.min(eligible.length, settings.maxChapterMessages);
  let boundaryCount = null;
  if (sceneShiftIds.size > 0) {
    for (let count = settings.minChapterMessages; count <= maxIndex; count += 1) {
      const nextMsg = eligible[count];
      if (nextMsg && sceneShiftIds.has(nextMsg.id)) {
        boundaryCount = count;
      }
    }
  }
  if (boundaryCount !== null) {
    const slice = eligible.slice(0, boundaryCount);
    return {
      messages: slice,
      sealReason: "scene_shift",
      startMessageIndex: slice[0].index_in_chat ?? 0,
      endMessageIndex: slice[slice.length - 1].index_in_chat ?? 0
    };
  }
  if (eligible.length >= settings.maxChapterMessages) {
    const slice = eligible.slice(0, settings.maxChapterMessages);
    return {
      messages: slice,
      sealReason: "window_cap",
      startMessageIndex: slice[0].index_in_chat ?? 0,
      endMessageIndex: slice[slice.length - 1].index_in_chat ?? 0
    };
  }
  return null;
}
function buildChapterRecord(input) {
  const { timeline, candidate } = input;
  const now = Date.now();
  const nextNumber = timeline.chapters.reduce((max, c) => Math.max(max, c.number), 0) + 1;
  const sourceFingerprints = {};
  let rawTokens = 0;
  for (const msg of candidate.messages) {
    sourceFingerprints[msg.id] = messageContentHash(msg);
    rawTokens += estimateTokens(msg.content);
  }
  const sourceSet = new Set(candidate.messages.map((m) => m.id));
  const discoveredAnchorIds = Object.values(timeline.reduced.anchors).filter((anchor) => anchor.evidence && sourceSet.has(anchor.evidence.messageId)).map((anchor) => anchor.id);
  const deltaSummary = input.deltaSummary.trim();
  return {
    id: `chap:${nextNumber}:${now.toString(36)}`,
    number: nextNumber,
    title: input.title.trim() || `Chapter ${nextNumber}`,
    deltaSummary,
    sourceMessageIds: candidate.messages.map((m) => m.id),
    sourceFingerprints,
    startMessageIndex: candidate.startMessageIndex,
    endMessageIndex: candidate.endMessageIndex,
    anchorIds: uniqueStrings([...input.anchorIds ?? [], ...discoveredAnchorIds]),
    entities: uniqueStrings(input.entities),
    sealReason: candidate.sealReason,
    rawTokens,
    compressedTokens: estimateTokens(deltaSummary),
    consolidatedIntoArcId: null,
    locked: false,
    createdAt: now,
    updatedAt: now
  };
}
function selectArcCandidate(timeline, settings, options) {
  const open = unconsolidatedChapters(timeline);
  const minNeeded = options?.forceManual ? 2 : settings.chaptersPerArc;
  if (open.length < minNeeded) return null;
  const batch = open.slice(0, options?.forceManual ? Math.min(open.length, settings.chaptersPerArc) : settings.chaptersPerArc);
  const anchorIdSet = new Set(batch.flatMap((c) => c.anchorIds));
  const preservedAnchors = Object.values(timeline.reduced.anchors).filter(
    (anchor) => anchor.status === "active" && anchorIdSet.has(anchor.id)
  );
  return { chapters: batch, preservedAnchors };
}
function buildArcRecord(input) {
  const { timeline, candidate } = input;
  const now = Date.now();
  const nextNumber = timeline.arcs.reduce((max, a) => Math.max(max, a.number), 0) + 1;
  const summary = input.summary.trim();
  const sourceMessageIds = candidate.chapters.flatMap((c) => c.sourceMessageIds);
  const rawTokens = candidate.chapters.reduce((sum, c) => sum + c.rawTokens, 0);
  const entities = uniqueStrings(candidate.chapters.flatMap((c) => c.entities));
  const preservedAnchorIds = candidate.preservedAnchors.map((a) => a.id);
  const arc = {
    id: `arc:${nextNumber}:${now.toString(36)}`,
    number: nextNumber,
    title: input.title.trim() || `Arc ${nextNumber}`,
    summary,
    chapterIds: candidate.chapters.map((c) => c.id),
    sourceMessageIds,
    startMessageIndex: Math.min(...candidate.chapters.map((c) => c.startMessageIndex)),
    endMessageIndex: Math.max(...candidate.chapters.map((c) => c.endMessageIndex)),
    preservedAnchorIds,
    entities,
    rawTokens,
    compressedTokens: estimateTokens(summary),
    consolidatedIntoVolumeId: null,
    locked: false,
    createdAt: now,
    updatedAt: now
  };
  const chapterIdSet = new Set(arc.chapterIds);
  for (const chapter of timeline.chapters) {
    if (chapterIdSet.has(chapter.id)) {
      chapter.consolidatedIntoArcId = arc.id;
      chapter.updatedAt = now;
    }
  }
  return arc;
}
function selectVolumeCandidate(timeline, settings, options) {
  const open = unconsolidatedArcs(timeline);
  const minNeeded = options?.forceManual ? 2 : settings.arcsPerVolume;
  if (open.length < minNeeded) return null;
  const batch = open.slice(0, options?.forceManual ? Math.min(open.length, settings.arcsPerVolume) : settings.arcsPerVolume);
  const anchorIdSet = new Set(batch.flatMap((a) => a.preservedAnchorIds));
  const preservedAnchors = Object.values(timeline.reduced.anchors).filter(
    (anchor) => anchor.status === "active" && anchorIdSet.has(anchor.id)
  );
  return { arcs: batch, preservedAnchors };
}
function buildVolumeRecord(input) {
  const { timeline, candidate } = input;
  const now = Date.now();
  const nextNumber = (timeline.volumes ?? []).reduce((max, v) => Math.max(max, v.number), 0) + 1;
  const summary = input.summary.trim();
  const sourceMessageIds = candidate.arcs.flatMap((a) => a.sourceMessageIds);
  const rawTokens = candidate.arcs.reduce((sum, a) => sum + a.rawTokens, 0);
  const entities = uniqueStrings(candidate.arcs.flatMap((a) => a.entities));
  const preservedAnchorIds = candidate.preservedAnchors.map((a) => a.id);
  const volume = {
    id: `vol:${nextNumber}:${now.toString(36)}`,
    number: nextNumber,
    title: input.title.trim() || `Volume ${nextNumber}`,
    summary,
    arcIds: candidate.arcs.map((a) => a.id),
    sourceMessageIds,
    startMessageIndex: Math.min(...candidate.arcs.map((a) => a.startMessageIndex)),
    endMessageIndex: Math.max(...candidate.arcs.map((a) => a.endMessageIndex)),
    preservedAnchorIds,
    entities,
    rawTokens,
    compressedTokens: estimateTokens(summary),
    locked: false,
    createdAt: now,
    updatedAt: now
  };
  const arcIdSet = new Set(volume.arcIds);
  for (const arc of timeline.arcs) {
    if (arcIdSet.has(arc.id)) {
      arc.consolidatedIntoVolumeId = volume.id;
      arc.updatedAt = now;
    }
  }
  return volume;
}

// src/compiler.ts
function messageText(msg) {
  if (typeof msg.content === "string") return msg.content;
  if (!Array.isArray(msg.content)) return "";
  return msg.content.map((part) => part.type === "text" ? part.text : "").filter(Boolean).join("\n");
}
function isChatHistoryMessage(msg) {
  return Boolean(msg.__isChatHistory) || typeof msg.sourceMessageId === "string";
}
function renderVolumeBlock(volume, header) {
  return `${header} Volume ${volume.number}: ${volume.title}
${volume.summary}`;
}
function renderArcBlock(arc, header) {
  return `${header} Arc ${arc.number}: ${arc.title}
${arc.summary}`;
}
function renderChapterBlock(chapter, header) {
  return `${header} Chapter ${chapter.number}: ${chapter.title}
${chapter.deltaSummary}`;
}
function chronicleSignatureFor(timeline) {
  const volSig = [...timeline.volumes ?? []].sort((a, b) => a.number - b.number).map((v) => `V${v.number}:${stableHash(v.title + "\n" + v.summary)}`).join("|");
  const arcSig = timeline.arcs.filter((a) => !a.consolidatedIntoVolumeId).sort((a, b) => a.number - b.number).map((a) => `A${a.number}:${stableHash(a.title + "\n" + a.summary)}`).join("|");
  const chapSig = timeline.chapters.filter((c) => !c.consolidatedIntoArcId).sort((a, b) => a.number - b.number).map((c) => `C${c.number}:${stableHash(c.title + "\n" + c.deltaSummary)}`).join("|");
  return stableHash(`${volSig}##${arcSig}##${chapSig}`);
}
function tokenizeWords(text) {
  const words = text.toLocaleLowerCase().match(/[a-z0-9']{3,}/g) ?? [];
  return new Set(words);
}
function lexicalOverlapScore(queryTokens, candidateText) {
  if (queryTokens.size === 0) return 0;
  const candTokens = tokenizeWords(candidateText);
  if (candTokens.size === 0) return 0;
  let hits = 0;
  for (const token of candTokens) {
    if (queryTokens.has(token)) hits += 1;
  }
  return Math.min(1, hits / Math.min(6, Math.max(1, candTokens.size)));
}
function cosineSimilarity(a, b) {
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
function entityOverlapCount(presentSet, entities) {
  let hits = 0;
  for (const ent of entities) {
    if (presentSet.has(normalizeNameKey(ent))) hits += 1;
  }
  return hits;
}
function buildEntityCentralityMap(timeline) {
  const counts = /* @__PURE__ */ new Map();
  const bump = (entities, weight) => {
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
function semanticBoost(timeline, embeddingKey, queryVector) {
  if (!queryVector || queryVector.length === 0) return 0;
  const rec = timeline.embeddings[embeddingKey];
  if (!rec || rec.vector.length !== queryVector.length) return 0;
  return cosineSimilarity(queryVector, rec.vector) * 28;
}
function buildDynamicRecallBlock(input) {
  const { timeline, settings, recentMessages, queryVector } = input;
  const reduced = timeline.reduced;
  const recentText = recentMessages.map(messageText).join("\n");
  const queryTokens = tokenizeWords(recentText);
  const recentLower = recentText.toLocaleLowerCase();
  const knownEntityNames = uniqueStrings([
    ...reduced.scene.presentCast,
    ...input.externalPresentCast ?? [],
    ...Object.values(reduced.relations).flatMap((r) => [r.from, r.to]),
    ...Object.values(reduced.secrets).flatMap((s) => [...s.knownBy, ...s.concealedFrom])
  ]);
  const speakerNames = recentMessages.map((m) => typeof m.name === "string" ? m.name.trim() : "").filter(Boolean);
  const detectedInRecent = knownEntityNames.filter((name) => {
    const k = normalizeNameKey(name);
    return k.length >= 2 && recentLower.includes(k);
  });
  const presentCast = uniqueStrings([
    ...reduced.scene.presentCast,
    ...input.externalPresentCast ?? [],
    ...speakerNames,
    ...detectedInRecent
  ]);
  const presentSet = new Set(presentCast.map(normalizeNameKey));
  const centrality = buildEntityCentralityMap(timeline);
  const scoredAnchors = Object.values(reduced.anchors).filter((a) => a.status === "active").map((item) => {
    let score = 20;
    if (item.pinned) score += 100;
    score += entityOverlapCount(presentSet, item.entities) * 30;
    score += lexicalOverlapScore(queryTokens, `${item.quote} ${item.note}`) * 20;
    score += semanticBoost(timeline, `anchor:${item.id}`, queryVector);
    return { item, score };
  }).sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id)).slice(0, settings.maxAnchorsInRecall);
  const allActiveSecrets = Object.values(reduced.secrets).filter((s) => s.status === "active");
  let omittedSecretCount = 0;
  const scoredSecrets = [];
  for (const secret of allActiveSecrets) {
    const knowerPresent = secret.knownBy.length === 0 || secret.knownBy.some((knower) => presentSet.has(normalizeNameKey(knower)));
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
  const scoredThreads = Object.values(reduced.threads).filter((t) => t.status === "open").map((item) => {
    let score = item.urgency === "high" ? 28 : item.urgency === "medium" ? 16 : 8;
    if (item.pinned) score += 100;
    score += entityOverlapCount(presentSet, item.entities) * 28;
    score += lexicalOverlapScore(queryTokens, `${item.title} ${item.summary}`) * 18;
    score += semanticBoost(timeline, `thread:${item.id}`, queryVector);
    return { item, score };
  }).sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id)).slice(0, settings.maxThreadsInRecall);
  const scoredRelations = Object.values(reduced.relations).filter((r) => r.status === "active").map((item) => {
    const fromPresent = presentSet.has(normalizeNameKey(item.from));
    const toPresent = presentSet.has(normalizeNameKey(item.to));
    let score = 0;
    if (item.pinned) score += 100;
    if (fromPresent && toPresent) score += 50;
    else if (fromPresent || toPresent) score += 24;
    score += lexicalOverlapScore(queryTokens, `${item.from} ${item.to} ${item.stance} ${item.summary}`) * 14;
    return { item, score };
  }).filter((entry) => entry.score > 0 || presentSet.size === 0).sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id)).slice(0, settings.maxRelationsInRecall);
  const scoredFacts = Object.values(reduced.facts).filter((f) => f.status === "active").map((item) => {
    let score = 4 + item.confidence * 6;
    if (item.pinned) score += 100;
    score += entityOverlapCount(presentSet, item.entities) * 26;
    const graphDegree = item.entities.reduce((sum, ent) => sum + (centrality.get(normalizeNameKey(ent)) ?? 0), 0);
    score += Math.min(20, graphDegree * 3);
    score += lexicalOverlapScore(queryTokens, item.text) * 20;
    score += semanticBoost(timeline, `fact:${item.id}`, queryVector);
    return { item, score };
  }).sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id)).slice(0, settings.maxFactsInRecall);
  const lines = [];
  const headerLine = settings.dynamicBlockHeader;
  let usedTokens = estimateTokens(headerLine);
  const budget = settings.dynamicTokenBudget;
  const tryPush = (line) => {
    const cost = estimateTokens(line);
    if (usedTokens + cost > budget) return false;
    lines.push(line);
    usedTokens += cost;
    return true;
  };
  const sceneParts = [];
  if (reduced.scene.location) sceneParts.push(`Location: ${reduced.scene.location}`);
  if (reduced.scene.timeCue) sceneParts.push(`Time: ${reduced.scene.timeCue}`);
  if (presentCast.length > 0) sceneParts.push(`Present: ${presentCast.join(", ")}`);
  if (reduced.scene.mood) sceneParts.push(`Tone: ${reduced.scene.mood}`);
  if (sceneParts.length > 0) {
    tryPush(`Scene \u2014 ${sceneParts.join(" | ")}`);
  }
  const includedAnchors = [];
  if (scoredAnchors.length > 0) {
    const sectionLines = [];
    for (const { item, score } of scoredAnchors) {
      const note = item.note ? ` (${item.note})` : "";
      const line = `- [${item.kind}] "${item.quote}"${note}`;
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
  const includedSecrets = [];
  if (scoredSecrets.length > 0) {
    const sectionLines = [];
    for (const { item, score } of scoredSecrets) {
      const known = item.knownBy.length > 0 ? `Known by: ${item.knownBy.join(", ")}` : "Known by: restricted";
      const hidden = item.concealedFrom.length > 0 ? ` | Concealed from: ${item.concealedFrom.join(", ")}` : "";
      const falseStr = item.falseBeliefs.length > 0 ? ` | False beliefs: ${item.falseBeliefs.map((fb) => `${fb.actor} believes "${fb.belief}"`).join("; ")}` : "";
      const line = `- ${item.summary} (${known}${hidden}${falseStr})`;
      if (usedTokens + estimateTokens(line) + (sectionLines.length === 0 ? 14 : 0) > budget) break;
      sectionLines.push(line);
      usedTokens += estimateTokens(line);
      includedSecrets.push({ id: item.id, score: Math.round(score), summary: item.summary, knownBy: [...item.knownBy] });
    }
    if (sectionLines.length > 0) {
      lines.push(
        "Epistemic Boundaries (characters who do NOT know a secret MUST NOT act on it):",
        ...sectionLines
      );
      usedTokens += 14;
    }
  }
  const includedThreads = [];
  if (scoredThreads.length > 0) {
    const sectionLines = [];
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
  const includedRelations = [];
  if (scoredRelations.length > 0) {
    const sectionLines = [];
    for (const { item, score } of scoredRelations) {
      const label = `${item.from} \u2192 ${item.to} (${item.stance})`;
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
  const includedFacts = [];
  if (scoredFacts.length > 0) {
    const sectionLines = [];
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
  const debug = {
    presentCast,
    includedFacts,
    includedThreads,
    includedSecrets,
    omittedSecretCount,
    includedRelations,
    includedAnchors
  };
  if (lines.length === 0) {
    return { blockText: null, tokens: 0, debug };
  }
  const blockText = `<lumi_memory_context>
${headerLine}
${lines.join("\n")}
</lumi_memory_context>`;
  return {
    blockText,
    tokens: estimateTokens(blockText),
    debug
  };
}
function compilePrompt(input) {
  const { messages, timeline, settings } = input;
  const chronicleSig = chronicleSignatureFor(timeline);
  const activeVolumes = [...timeline.volumes ?? []].sort((a, b) => a.number - b.number);
  const activeArcs = timeline.arcs.filter((a) => !a.consolidatedIntoVolumeId).sort((a, b) => a.number - b.number);
  const activeChapters = timeline.chapters.filter((c) => !c.consolidatedIntoArcId).sort((a, b) => a.number - b.number);
  const coveredMessageIds = /* @__PURE__ */ new Set();
  const slots = [];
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
      label: `LumiMemory \u2014 Volume ${vol.number}: ${vol.title}`,
      startIdx: vol.startMessageIndex,
      endIdx: vol.endMessageIndex,
      tokens: estimateTokens(content),
      emitted: false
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
      label: `LumiMemory \u2014 Arc ${arc.number}: ${arc.title}`,
      startIdx: arc.startMessageIndex,
      endIdx: arc.endMessageIndex,
      tokens: estimateTokens(content),
      emitted: false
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
      label: `LumiMemory \u2014 Chapter ${ch.number}: ${ch.title}`,
      startIdx: ch.startMessageIndex,
      endIdx: ch.endMessageIndex,
      tokens: estimateTokens(content),
      emitted: false
    });
  }
  slots.sort((a, b) => a.startIdx - b.startIdx || a.endIdx - b.endIdx);
  const splicedMessages = [];
  const breakdown = [];
  const splicedVolumes = [];
  const splicedArcs = [];
  const splicedChapters = [];
  let rawHistoryTokens = 0;
  let compiledChronicleTokens = 0;
  let firstVerbatimIndex = null;
  let histEnd = -1;
  const verbatimHistoryIndices = [];
  const flushSlotsBefore = (insertPos, beforeChatIdx) => {
    const toInsert = [];
    for (const slot of slots) {
      if (slot.emitted || slot.endIdx >= beforeChatIdx) continue;
      slot.emitted = true;
      compiledChronicleTokens += slot.tokens;
      const msg = {
        role: settings.chronicleRole,
        content: slot.content,
        __lumimemoryChronicle: slot.label
      };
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
  let leadingSysEnd = 0;
  while (leadingSysEnd < splicedMessages.length && splicedMessages[leadingSysEnd].role === "system" && !isChatHistoryMessage(splicedMessages[leadingSysEnd])) {
    leadingSysEnd += 1;
  }
  flushSlotsBefore(histEnd < 0 ? leadingSysEnd : histEnd, Number.POSITIVE_INFINITY);
  if (rawHistoryTokens < compiledChronicleTokens) {
    const coveredRaw = activeVolumes.reduce((s, v) => s + v.rawTokens, 0) + activeArcs.reduce((s, a) => s + a.rawTokens, 0) + activeChapters.reduce((s, c) => s + c.rawTokens, 0);
    rawHistoryTokens = Math.max(rawHistoryTokens, coveredRaw);
  }
  const recentVerbatimMessages = verbatimHistoryIndices.slice(-4).map((idx) => splicedMessages[idx]);
  const dynamic = buildDynamicRecallBlock({
    timeline,
    settings,
    recentMessages: recentVerbatimMessages,
    externalPresentCast: input.externalPresentCast,
    queryVector: input.queryVector
  });
  let dynamicInsertIndex = null;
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
      if (verbatimHistoryIndices.length > 0) {
        const targetPos = Math.max(0, verbatimHistoryIndices.length - settings.lateTailDepth);
        dynamicInsertIndex = verbatimHistoryIndices[targetPos];
      } else {
        dynamicInsertIndex = splicedMessages.length;
      }
    }
    for (const entry of breakdown) {
      if (entry.messageIndex >= dynamicInsertIndex) {
        entry.messageIndex += 1;
      }
    }
    splicedMessages.splice(dynamicInsertIndex, 0, { role: "system", content: dynamic.blockText });
    breakdown.push({ messageIndex: dynamicInsertIndex, name: "LumiMemory \u2014 Active Story Memory" });
  }
  const compiledMessageHashes = [];
  const compiledMessageTokens = [];
  let totalPromptChars = 0;
  for (const msg of splicedMessages) {
    const txt = messageText(msg);
    totalPromptChars += txt.length;
    compiledMessageHashes.push(stableHash(`${msg.role}|${msg.name ?? ""}|${txt}`));
    compiledMessageTokens.push(estimateTokens(txt));
  }
  const prefixBoundary = dynamicInsertIndex ?? splicedMessages.length;
  const prefixHash = stableHash(compiledMessageHashes.slice(0, prefixBoundary).join("|"));
  let prefixChars = 0;
  for (let i = 0; i < prefixBoundary; i += 1) {
    prefixChars += messageText(splicedMessages[i]).length;
  }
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
  const previousPrefixPreserved = typeof input.previousPrefixBoundary === "number" && input.previousPrefixBoundary > 0 && matchedCount >= input.previousPrefixBoundary;
  const exactCommonPrefixRatio = totalCompiledTokens > 0 ? Math.min(1, exactCommonPrefixTokens / totalCompiledTokens) : 0;
  const estimatedCacheRatio = totalPromptChars > 0 ? Math.min(1, prefixChars / totalPromptChars) : 0;
  const compressionRatio = rawHistoryTokens > 0 ? Math.max(0, 1 - (compiledChronicleTokens + dynamic.tokens) / rawHistoryTokens) : 0;
  const preview = {
    chatId: timeline.chatId,
    revision: timeline.revision,
    capturedAt: Date.now(),
    active: timeline.active && !timeline.paused,
    reason: !timeline.active ? "LumiMemory is inactive for this chat." : timeline.paused ? "LumiMemory is paused for this chat." : null,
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
    recallDebug: dynamic.debug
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
    totalPromptChars
  };
}

// src/controller.ts
var THINK_BLOCK_RE = /<think[\s\S]*?<\/think>/gi;
var VALID_EVENT_KINDS = /* @__PURE__ */ new Set([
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
  "scene_shift"
]);
var rpmHistory = /* @__PURE__ */ new Map();
var adaptiveLowEffortModels = /* @__PURE__ */ new Set();
function isReasoningOffUnsupportedError(error) {
  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLocaleLowerCase();
  return lower.includes("thinking.type.disabled") || lower.includes("thinking") && lower.includes("adaptive") || lower.includes("disabled") && lower.includes("not supported") && lower.includes("thinking");
}
function isAbortError(error) {
  return Boolean(error && typeof error === "object" && "name" in error && error.name === "AbortError");
}
function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function asText(value) {
  return typeof value === "string" ? value.trim() : "";
}
function sanitizeControllerText(value) {
  return value.replace(THINK_BLOCK_RE, "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();
}
function parseJsonValue(content) {
  const cleaned = sanitizeControllerText(content);
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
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
              return JSON.parse(candidate);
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
async function waitForRpmSlot(userId, rpm, signal) {
  if (rpm <= 0) return;
  const now = Date.now();
  const windowMs = 6e4;
  const recent = (rpmHistory.get(userId) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= rpm) {
    const waitMs = Math.max(50, windowMs - (now - recent[0]) + 25);
    await new Promise((resolve, reject) => {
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
async function resolveConnection(settings, userId, fallbackConnectionId) {
  const chosenId = settings.controllerConnectionId || fallbackConnectionId || null;
  if (chosenId) {
    const conn = await spindle.connections.get(chosenId, userId).catch(() => null);
    if (conn) {
      return {
        id: conn.id,
        provider: conn.provider ?? null,
        model: settings.controllerModel.trim() || conn.model || null
      };
    }
  }
  const list = await spindle.connections.list(userId).catch(() => []);
  const def = list.find((c) => c.is_default) ?? list[0] ?? null;
  return {
    id: def?.id ?? null,
    provider: def?.provider ?? null,
    model: settings.controllerModel.trim() || def?.model || null
  };
}
async function runStructuredQuietCall(input) {
  const startedAt = Date.now();
  const conn = await resolveConnection(input.settings, input.userId, input.fallbackConnectionId);
  await waitForRpmSlot(input.userId, input.settings.controllerRequestsPerMinute, input.signal);
  const timeoutMs = input.settings.controllerTimeoutSeconds * 1e3;
  const timeoutCtrl = new AbortController();
  const timer = setTimeout(() => timeoutCtrl.abort(new Error(`Sidecar timed out after ${input.settings.controllerTimeoutSeconds}s`)), timeoutMs);
  const onParentAbort = () => timeoutCtrl.abort(input.signal?.reason);
  input.signal?.addEventListener("abort", onParentAbort, { once: true });
  try {
    const modelKey = `${conn.provider ?? ""}:${conn.model ?? ""}`;
    const makePayload = (reasoningOverride) => ({
      type: "quiet",
      messages: [
        { role: "system", content: input.systemPrompt },
        { role: "user", content: input.userPrompt }
      ],
      parameters: {
        temperature: input.settings.controllerTemperature,
        model: input.settings.controllerModel.trim() || ""
      },
      tools: [
        {
          name: input.toolName,
          description: input.toolDescription,
          parameters: input.schema
        }
      ],
      ...reasoningOverride ? { reasoning: reasoningOverride } : {},
      ...conn.id ? { connection_id: conn.id } : {},
      ...input.chatId ? { chat_id: input.chatId } : {},
      userId: input.userId,
      signal: timeoutCtrl.signal
    });
    const initialReasoning = !input.settings.disableControllerReasoning ? void 0 : adaptiveLowEffortModels.has(modelKey) ? { source: "custom", apiReasoning: true, effort: "low" } : { source: "off" };
    let response;
    try {
      response = await spindle.generate.quiet(
        makePayload(initialReasoning)
      );
    } catch (firstErr) {
      if (initialReasoning?.source === "off" && isReasoningOffUnsupportedError(firstErr)) {
        adaptiveLowEffortModels.add(modelKey);
        response = await spindle.generate.quiet(
          makePayload({ source: "custom", apiReasoning: true, effort: "low" })
        );
      } else {
        throw firstErr;
      }
    }
    const obj = asObject(response);
    const content = sanitizeControllerText(asText(obj.content));
    const reasoning = sanitizeControllerText(asText(obj.reasoning));
    const toolCalls = (Array.isArray(obj.tool_calls) ? obj.tool_calls : []).map(asObject);
    const matchingTool = toolCalls.find((call) => asText(call.name) === input.toolName && Object.keys(asObject(call.args)).length > 0);
    const toolArgs = matchingTool ? asObject(matchingTool.args) : null;
    const contentParsed = toolArgs ? null : parseJsonValue(content);
    const reasoningParsed = toolArgs || contentParsed !== null ? null : parseJsonValue(reasoning);
    const parsed = toolArgs ?? contentParsed ?? reasoningParsed;
    const structuredSource = toolArgs ? "tool" : contentParsed !== null ? "content_json" : reasoningParsed !== null ? "reasoning_json" : "none";
    const usage = asObject(obj.usage);
    const inputTokens = typeof usage.prompt_tokens === "number" && Number.isFinite(usage.prompt_tokens) ? Math.max(0, Math.round(usage.prompt_tokens)) : null;
    return {
      parsed,
      raw: toolArgs ? JSON.stringify(toolArgs) : content || reasoning,
      provider: conn.provider,
      model: conn.model,
      structuredSource,
      inputTokens,
      durationMs: Date.now() - startedAt
    };
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", onParentAbort);
  }
}
function renderTranscriptBatch(messages) {
  return messages.map((m) => {
    const speaker = m.name?.trim() || m.role;
    return `<message id="${m.id}" index="${m.index_in_chat ?? 0}" role="${m.role}" speaker="${speaker}">
${m.content}
</message>`;
  }).join("\n");
}
function buildCompactLedgerSnapshot(timeline) {
  const r = timeline.reduced;
  return {
    scene: {
      location: r.scene.location,
      timeCue: r.scene.timeCue,
      presentCast: r.scene.presentCast,
      mood: r.scene.mood
    },
    activeFacts: Object.values(r.facts).filter((f) => f.status === "active").slice(-40).map((f) => ({ id: f.id, category: f.category, entities: f.entities, text: f.text, locked: f.locked })),
    openThreads: Object.values(r.threads).filter((t) => t.status === "open").slice(-25).map((t) => ({ id: t.id, title: t.title, summary: t.summary, urgency: t.urgency, entities: t.entities, locked: t.locked })),
    activeSecrets: Object.values(r.secrets).filter((s) => s.status === "active").slice(-25).map((s) => ({
      id: s.id,
      summary: s.summary,
      knownBy: s.knownBy,
      concealedFrom: s.concealedFrom,
      falseBeliefs: s.falseBeliefs,
      locked: s.locked
    })),
    activeRelations: Object.values(r.relations).filter((rel) => rel.status === "active").slice(-25).map((rel) => ({ id: rel.id, from: rel.from, to: rel.to, stance: rel.stance, summary: rel.summary, locked: rel.locked })),
    activeAnchors: Object.values(r.anchors).filter((a) => a.status === "active").slice(-25).map((a) => ({ id: a.id, kind: a.kind, quote: a.quote, note: a.note, entities: a.entities, locked: a.locked }))
  };
}
var EXTRACTION_TOOL_SCHEMA = {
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
            enum: [...VALID_EVENT_KINDS]
          },
          messageId: { type: "string", description: "Exact message id from the batch supporting this event." },
          targetId: {
            type: ["string", "null"],
            description: "Existing ledger item ID when superseding, retracting, updating, resolving, abandoning, or revealing."
          },
          excerpt: { type: "string", description: "Short verbatim supporting quote or phrase (<= 140 chars)." },
          payload: {
            type: "object",
            description: "Fields for this event kind (e.g. text/category/entities for fact; title/summary/urgency for thread; summary/knownBy/concealedFrom/falseBeliefs for secret; from/to/stance/summary for relation; kind/quote/note for anchor; location/timeCue/presentCast/mood for scene_shift)."
          }
        },
        required: ["kind", "messageId", "payload"]
      }
    }
  },
  required: ["events"]
};
var EXTRACTION_SYSTEM_PROMPT = [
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
  "Every event MUST cite an exact messageId from the supplied batch. Returning an empty events array is valid when nothing durable changed."
].join("\n");
function normalizeExtractionEvents(parsed, batchMessages) {
  const obj = asObject(parsed);
  const rawEvents = Array.isArray(obj.events) ? obj.events : [];
  const msgById = new Map(batchMessages.map((m) => [m.id, m]));
  const seenKeys = /* @__PURE__ */ new Set();
  const now = Date.now();
  const events = [];
  for (let i = 0; i < rawEvents.length; i += 1) {
    const item = asObject(rawEvents[i]);
    const kind = asText(item.kind);
    if (!VALID_EVENT_KINDS.has(kind)) continue;
    const msgId = asText(item.messageId);
    const sourceMsg = msgById.get(msgId);
    if (!sourceMsg) continue;
    const targetId = asText(item.targetId) || null;
    const payload = asObject(item.payload);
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
        excerpt: asText(item.excerpt).slice(0, 160)
      },
      timestamp: now + i,
      payload
    });
  }
  return events;
}
async function extractLedgerEvents(input) {
  const startedAt = Date.now();
  const compact = buildCompactLedgerSnapshot(input.timeline);
  const userPrompt = [
    "<current_ledger>",
    JSON.stringify(compact, null, 2),
    "</current_ledger>",
    "",
    "<transcript_batch>",
    renderTranscriptBatch(input.batch),
    "</transcript_batch>"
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
      signal: input.signal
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
        summary: `Analyzed ${input.batch.length} messages \u2192 ${events.length} ledger event${events.length === 1 ? "" : "s"}.`,
        error: null
      }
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
        error: msg
      }
    };
  }
}
var CHAPTER_TOOL_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Concise 2-6 word evocative chapter title." },
    deltaSummary: {
      type: "string",
      description: "Dense narrative-delta summary (2-6 sentences). Do NOT repeat facts already established in prior chapters; focus only on new plot beats, choices, emotional shifts, and consequences."
    },
    entities: {
      type: "array",
      items: { type: "string" },
      description: "Key characters, factions, locations, or artifacts central to this chapter."
    }
  },
  required: ["title", "deltaSummary", "entities"]
};
var CHAPTER_SYSTEM_PROMPT = [
  "You are LumiMemory's delta-compression archivist.",
  "Call lumi_memory_seal_chapter_v1 (or reply with raw JSON) exactly once.",
  "Compress the given scene/messages into a tight, high-signal NARRATIVE DELTA chapter summary.",
  "Rules:",
  "1. NEVER re-explain world lore, backstories, or facts already established in prior_chronicle.",
  "2. Preserve causal chains, decisive dialogue outcomes, physical changes, emotional turning points, and unresolved hooks.",
  "3. Keep it crisp (roughly 60-180 words): dense and concrete, never vague meta-commentary like 'they talked about their feelings'.",
  "4. Maintain objective past tense and exact character names."
].join("\n");
function normalizeChapterOutput(parsed, fallbackNumber) {
  const obj = asObject(parsed);
  const deltaSummary = asText(obj.deltaSummary || obj.summary);
  if (!deltaSummary) return null;
  const title = asText(obj.title) || `Chapter ${fallbackNumber}`;
  const entities = Array.isArray(obj.entities) ? uniqueStrings(obj.entities.filter((v) => typeof v === "string")) : [];
  return { title, deltaSummary, entities };
}
async function sealChapterWithController(input) {
  const startedAt = Date.now();
  const nextNumber = input.timeline.chapters.reduce((max, c) => Math.max(max, c.number), 0) + 1;
  const priorChronicle = [
    ...input.timeline.arcs.map((a) => `Arc ${a.number} (${a.title}): ${a.summary}`),
    ...input.timeline.chapters.filter((c) => !c.consolidatedIntoArcId).slice(-6).map((c) => `Chapter ${c.number} (${c.title}): ${c.deltaSummary}`)
  ].join("\n");
  const userPrompt = [
    priorChronicle ? `<prior_chronicle>
${priorChronicle}
</prior_chronicle>` : "<prior_chronicle>(Start of story)</prior_chronicle>",
    "",
    "<messages_to_seal>",
    renderTranscriptBatch(input.candidate.messages),
    "</messages_to_seal>"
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
      signal: input.signal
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
        error: null
      }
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
        error: error instanceof Error ? error.message : String(error)
      }
    };
  }
}
var ARC_TOOL_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Concise 2-6 word evocative Arc title." },
    summary: {
      type: "string",
      description: "Cohesive multi-chapter Arc summary (4-8 sentences) preserving major plot turns, character arcs, and lasting consequences."
    }
  },
  required: ["title", "summary"]
};
var ARC_SYSTEM_PROMPT = [
  "You are LumiMemory's long-form Arc consolidator.",
  "Call lumi_memory_consolidate_arc_v1 (or reply with raw JSON) exactly once.",
  "Synthesize the given sequence of chapters into one durable, high-signal Arc summary.",
  "Unresolved verbatim anchors (exact vows, injuries, nicknames, key items) are stored separately outside the Arc, so focus the Arc on plot trajectory, turning points, relationship shifts, and irreversible consequences."
].join("\n");
function normalizeArcOutput(parsed, fallbackNumber) {
  const obj = asObject(parsed);
  const summary = asText(obj.summary);
  if (!summary) return null;
  return {
    title: asText(obj.title) || `Arc ${fallbackNumber}`,
    summary
  };
}
async function consolidateArcWithController(input) {
  const startedAt = Date.now();
  const nextNumber = input.timeline.arcs.reduce((max, a) => Math.max(max, a.number), 0) + 1;
  const chaptersText = input.candidate.chapters.map((c) => `Chapter ${c.number} \u2014 ${c.title}:
${c.deltaSummary}`).join("\n\n");
  const anchorsText = input.candidate.preservedAnchors.map((a) => `- [${a.kind}] "${a.quote}"`).join("\n");
  const userPrompt = [
    "<chapters_to_consolidate>",
    chaptersText,
    "</chapters_to_consolidate>",
    anchorsText ? `
<preserved_verbatim_anchors>
${anchorsText}
</preserved_verbatim_anchors>` : ""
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
      signal: input.signal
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
        error: null
      }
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
        error: error instanceof Error ? error.message : String(error)
      }
    };
  }
}
var VOLUME_TOOL_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Concise 2-6 word evocative Volume title." },
    summary: {
      type: "string",
      description: "High-level multi-arc Volume chronicle (5-10 sentences) preserving overarching plot trajectory, major character transformations, and irreversible world changes."
    }
  },
  required: ["title", "summary"]
};
var VOLUME_SYSTEM_PROMPT = [
  "You are LumiMemory's marathon-campaign Volume consolidator.",
  "Call lumi_memory_consolidate_volume_v1 (or reply with raw JSON) exactly once.",
  "Synthesize the given sequence of Arcs into one compact, enduring Volume chronicle.",
  "All unresolved verbatim anchors (vows, injuries, nicknames, key items) are preserved separately outside the Volume, so focus on macro story momentum, major alliances/betrayals, and permanent consequences."
].join("\n");
async function consolidateVolumeWithController(input) {
  const startedAt = Date.now();
  const nextNumber = (input.timeline.volumes ?? []).reduce((max, v) => Math.max(max, v.number), 0) + 1;
  const arcsText = input.candidate.arcs.map((a) => `Arc ${a.number} \u2014 ${a.title}:
${a.summary}`).join("\n\n");
  const anchorsText = input.candidate.preservedAnchors.map((a) => `- [${a.kind}] "${a.quote}"`).join("\n");
  const userPrompt = [
    "<arcs_to_consolidate>",
    arcsText,
    "</arcs_to_consolidate>",
    anchorsText ? `
<preserved_verbatim_anchors>
${anchorsText}
</preserved_verbatim_anchors>` : ""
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
      signal: input.signal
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
        error: null
      }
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
        error: error instanceof Error ? error.message : String(error)
      }
    };
  }
}
async function testControllerConnection(input) {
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
        required: ["ok"]
      },
      systemPrompt: 'Respond by calling lumi_memory_ping_v1 with ok=true, or return {"ok":true}.',
      userPrompt: "Connectivity check."
    });
    const parsed = asObject(res.parsed);
    const ok = Boolean(parsed.ok);
    return {
      ok,
      message: ok ? `Connected (${res.structuredSource}) in ${res.durationMs}ms.` : "Model replied, but did not return valid structured JSON.",
      durationMs: res.durationMs,
      provider: res.provider,
      model: res.model
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - startedAt,
      provider: null,
      model: null
    };
  }
}

// src/decisions.ts
var DECISION_TIMEOUT_MS = 15e3;
function noulProbability(answer) {
  if (!answer || answer.type !== "noul") return null;
  return typeof answer.noul === "number" && Number.isFinite(answer.noul) ? Math.min(1, Math.max(0, answer.noul)) : null;
}
function interpretMemoryDecisionAnswers(answers, confidenceFloor, meta) {
  const floor = Math.min(0.95, Math.max(0.5, confidenceFloor));
  const sceneProb = noulProbability(answers.scene_boundary);
  const worthProb = noulProbability(answers.worth_extracting);
  const anchorProb = noulProbability(answers.verbatim_anchor_present);
  const sceneBoundary = sceneProb !== null && sceneProb >= floor;
  const verbatimAnchorPresent = anchorProb !== null && anchorProb >= floor;
  const confidentNoWorth = worthProb !== null && worthProb <= 1 - floor;
  const confidentSkipExtraction = confidentNoWorth && !verbatimAnchorPresent && !sceneBoundary;
  const worthExtracting = !confidentSkipExtraction;
  return {
    ok: true,
    sceneBoundary,
    sceneBoundaryProb: sceneProb,
    worthExtracting,
    worthExtractingProb: worthProb,
    verbatimAnchorPresent,
    verbatimAnchorProb: anchorProb,
    confidentSkipExtraction,
    model: meta.model,
    durationMs: meta.durationMs,
    error: null
  };
}
function buildMemoryDecisionQuestions(options) {
  const questions = {};
  if (options.askSceneBoundary) {
    questions.scene_boundary = {
      type: "noul",
      instructions: "Did a clear narrative scene break occur between the earlier exchange and the latest message(s) \u2014 such as moving to a new location, a meaningful time skip, key characters leaving/entering, or closing a dramatic beat so a new chapter can start cleanly?",
      criteria: {
        true: "A clear scene transition, time skip, location change, or beat closure happened.",
        false: "The same ongoing conversation, fight, or continuous beat is still in progress."
      }
    };
  }
  if (options.askWorthExtracting) {
    questions.worth_extracting = {
      type: "noul",
      instructions: "Does the new exchange introduce or change any durable story fact, relationship stance, secret, plot thread, location, or meaningful character decision worth recording in long-term memory?",
      criteria: {
        true: "Contains new durable facts, plot developments, relationship shifts, secrets, or decisions.",
        false: "Purely atmospheric prose, routine banter, or repetition with no durable state change."
      }
    };
    questions.verbatim_anchor_present = {
      type: "noul",
      instructions: "Does the new exchange contain a solemn vow, exact promise, distinctive nickname, physical injury, key object, or Chekhov's-gun detail whose exact wording should be preserved verbatim?",
      criteria: {
        true: "Contains a specific quote, vow, injury, nickname, or key item to preserve verbatim.",
        false: "No special verbatim anchor detail appears in this exchange."
      }
    };
  }
  return questions;
}
function compactTranscriptForDecision(messages, maxChars = 4200) {
  const formatted = messages.map((m) => {
    const speaker = m.name?.trim() || m.role;
    const body = m.content.trim().slice(0, 750);
    return `[#${m.index_in_chat ?? 0} ${speaker}]: ${body}`;
  });
  let joined = formatted.join("\n\n");
  if (joined.length > maxChars) {
    joined = joined.slice(joined.length - maxChars);
  }
  return joined;
}
async function evaluateMemoryDecisions(input) {
  const startedAt = Date.now();
  const questions = buildMemoryDecisionQuestions({
    askSceneBoundary: input.askSceneBoundary,
    askWorthExtracting: input.askWorthExtracting
  });
  if (Object.keys(questions).length === 0) {
    const emptyVerdict = {
      ok: true,
      sceneBoundary: false,
      sceneBoundaryProb: null,
      worthExtracting: true,
      worthExtractingProb: null,
      verbatimAnchorPresent: false,
      verbatimAnchorProb: null,
      confidentSkipExtraction: false,
      model: null,
      durationMs: 0,
      error: null
    };
    return {
      verdict: emptyVerdict,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "decision",
        startedAt,
        durationMs: 0,
        ok: true,
        provider: null,
        model: null,
        structuredSource: "tool",
        inputTokens: null,
        summary: "No decision questions requested.",
        error: null
      }
    };
  }
  const evalFn = input.evaluator ?? (typeof spindle !== "undefined" && typeof spindle.decisions?.evaluate === "function" ? (req2, opts) => spindle.decisions.evaluate(req2, opts) : null);
  if (!evalFn) {
    const errMsg = "Host Decision API (decisions-v1) is unavailable.";
    return {
      verdict: {
        ok: false,
        sceneBoundary: false,
        sceneBoundaryProb: null,
        worthExtracting: true,
        worthExtractingProb: null,
        verbatimAnchorPresent: false,
        verbatimAnchorProb: null,
        confidentSkipExtraction: false,
        model: null,
        durationMs: Date.now() - startedAt,
        error: errMsg
      },
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "decision",
        startedAt,
        durationMs: Date.now() - startedAt,
        ok: false,
        provider: null,
        model: null,
        structuredSource: "none",
        inputTokens: null,
        summary: errMsg,
        error: errMsg
      }
    };
  }
  const statePayload = {
    earlier_exchange: compactTranscriptForDecision(input.priorContextMessages.slice(-4), 1800),
    new_exchange: compactTranscriptForDecision(input.candidateMessages.slice(-6), 2400)
  };
  const req = {
    state: statePayload,
    questions,
    userId: input.userId
  };
  if (input.settings.decisionConnectionId) req.connection_id = input.settings.decisionConnectionId;
  if (input.settings.decisionModel.trim()) req.model = input.settings.decisionModel.trim();
  const timeoutCtrl = new AbortController();
  const timer = setTimeout(() => timeoutCtrl.abort(new Error("Decision model timed out.")), DECISION_TIMEOUT_MS);
  const onParentAbort = () => timeoutCtrl.abort(input.signal?.reason);
  input.signal?.addEventListener("abort", onParentAbort, { once: true });
  try {
    const res = await evalFn(req, { signal: timeoutCtrl.signal });
    const durationMs = Date.now() - startedAt;
    const verdict = interpretMemoryDecisionAnswers(res.answers, input.settings.decisionConfidenceFloor, {
      model: res.model ?? null,
      durationMs
    });
    const parts = [];
    if (verdict.sceneBoundaryProb !== null) {
      parts.push(`scene_break=${verdict.sceneBoundaryProb.toFixed(2)}${verdict.sceneBoundary ? " (YES)" : ""}`);
    }
    if (verdict.worthExtractingProb !== null) {
      parts.push(`worth_extracting=${verdict.worthExtractingProb.toFixed(2)}${verdict.confidentSkipExtraction ? " (SKIP)" : ""}`);
    }
    if (verdict.verbatimAnchorProb !== null) {
      parts.push(`anchor=${verdict.verbatimAnchorProb.toFixed(2)}${verdict.verbatimAnchorPresent ? " (YES)" : ""}`);
    }
    return {
      verdict,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "decision",
        startedAt,
        durationMs,
        ok: true,
        provider: res.provider ?? null,
        model: res.model ?? null,
        structuredSource: "tool",
        inputTokens: typeof res.usage?.input_tokens === "number" ? res.usage.input_tokens : null,
        summary: parts.join(" \xB7 ") || "Decision evaluated.",
        error: null
      }
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const msg = error instanceof Error ? error.message : String(error);
    return {
      verdict: {
        ok: false,
        sceneBoundary: false,
        sceneBoundaryProb: null,
        worthExtracting: true,
        worthExtractingProb: null,
        verbatimAnchorPresent: false,
        verbatimAnchorProb: null,
        confidentSkipExtraction: false,
        model: null,
        durationMs,
        error: msg
      },
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "decision",
        startedAt,
        durationMs,
        ok: false,
        provider: null,
        model: null,
        structuredSource: "none",
        inputTokens: null,
        summary: "Decision evaluation failed (fell back safely).",
        error: msg
      }
    };
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", onParentAbort);
  }
}
async function testDecisionConnection(input) {
  const samplePrior = [
    { id: "sample-0", index_in_chat: 0, role: "assistant", name: "Elara", content: "They argued in the noisy harbor tavern until midnight, then stepped outside into the rain." }
  ];
  const sampleNew = [
    { id: "sample-1", index_in_chat: 1, role: "user", name: "Rowan", content: "Three days later at the mountain abbey, Rowan swore: 'If the bells ring twice, burn the ledger.'" }
  ];
  const { verdict, run } = await evaluateMemoryDecisions({
    userId: input.userId,
    settings: input.settings,
    priorContextMessages: samplePrior,
    candidateMessages: sampleNew,
    askSceneBoundary: true,
    askWorthExtracting: true
  });
  if (!verdict.ok) {
    return {
      ok: false,
      message: verdict.error ?? "Decision test failed.",
      durationMs: verdict.durationMs,
      model: verdict.model
    };
  }
  return {
    ok: true,
    message: `Connected in ${verdict.durationMs}ms \xB7 ${run.summary}`,
    durationMs: verdict.durationMs,
    model: verdict.model
  };
}

// src/lumi-state.ts
var LUMI_STATE_PROTOCOL = "lumi_state.v1";
var LUMI_STATE_SCHEMA_VERSION = 1;
var LUMI_MEMORY_STATE_ENDPOINT = `${EXTENSION_ID}.state.current`;
function makeMemoryLumiStateSnapshot(timeline, generatedAt = Date.now()) {
  if (!timeline || !timeline.active) {
    return {
      protocol: LUMI_STATE_PROTOCOL,
      schemaVersion: LUMI_STATE_SCHEMA_VERSION,
      source: {
        extensionId: EXTENSION_ID,
        extensionVersion: EXTENSION_VERSION,
        endpoint: LUMI_MEMORY_STATE_ENDPOINT
      },
      chatId: timeline?.chatId ?? null,
      revision: timeline?.revision ?? 0,
      freshness: "unavailable",
      generatedAt,
      updatedAt: timeline?.updatedAt ?? null,
      visibility: "public",
      state: { locations: [], times: [], cast: [], objects: [], conditions: [], threads: [] }
    };
  }
  const scene = timeline.reduced.scene;
  const provenance = {
    extensionId: EXTENSION_ID,
    method: "event_sourced_reducer",
    observedAt: scene.updatedAt || timeline.updatedAt
  };
  const locations = scene.location ? [{ id: "scene:location", name: scene.location, current: true, provenance }] : [];
  const times = scene.timeCue ? [{ id: "scene:time", label: scene.timeCue, current: true, provenance }] : [];
  const cast = scene.presentCast.map((name) => {
    const slug = name.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, "_");
    return {
      id: `memory_cast:${slug}`,
      actor: { namespace: "lumi_memory.entity", id: slug, kind: "npc" },
      links: [],
      name,
      aliases: [],
      present: true,
      confirmed: true,
      publicStance: "",
      provenance
    };
  });
  const threads = Object.values(timeline.reduced.threads).filter((t) => t.status === "open").map((t) => ({
    id: t.id,
    title: t.title,
    summary: t.summary,
    status: t.status,
    urgency: t.urgency,
    entities: [...t.entities],
    provenance: {
      extensionId: EXTENSION_ID,
      method: t.manual ? "manual" : "event_sourced_reducer",
      observedAt: t.updatedAt
    }
  }));
  return {
    protocol: LUMI_STATE_PROTOCOL,
    schemaVersion: LUMI_STATE_SCHEMA_VERSION,
    source: {
      extensionId: EXTENSION_ID,
      extensionVersion: EXTENSION_VERSION,
      endpoint: LUMI_MEMORY_STATE_ENDPOINT
    },
    chatId: timeline.chatId,
    revision: timeline.revision,
    freshness: timeline.pendingMessageCount > 0 || timeline.paused ? "stale" : "fresh",
    generatedAt,
    updatedAt: timeline.updatedAt,
    visibility: "public",
    state: { locations, times, cast, objects: [], conditions: [], threads }
  };
}
function extractPresentCastFromExternalSnapshot(snapshot, expectedChatId) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return [];
  const obj = snapshot;
  if (obj.chatId && obj.chatId !== expectedChatId) return [];
  const state = obj.state && typeof obj.state === "object" ? obj.state : null;
  const cast = Array.isArray(state?.cast) ? state.cast : Array.isArray(obj.actors) ? obj.actors : [];
  const out = [];
  for (const entry of cast) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry;
    if (rec.present === false) continue;
    const name = typeof rec.name === "string" ? rec.name.trim() : typeof rec.canonicalName === "string" ? rec.canonicalName.trim() : "";
    if (name) out.push(name);
  }
  return out;
}

// src/storage.ts
var SETTINGS_PATH = "global/settings.json";
var MEMORIES_DIR = "memories";
function memoryPath(chatId) {
  return `${MEMORIES_DIR}/${encodeURIComponent(chatId)}.json`;
}
async function loadSettings(userId) {
  const stored = await spindle.userStorage.getJson(SETTINGS_PATH, { fallback: DEFAULT_SETTINGS, userId });
  return normalizeSettings(stored);
}
async function saveSettings(userId, patch) {
  const current = await loadSettings(userId);
  const next = normalizeSettings({ ...current, ...patch });
  await spindle.userStorage.setJson(SETTINGS_PATH, next, { indent: 2, userId });
  return next;
}
async function loadTimeline(chatId, userId) {
  const stored = await spindle.userStorage.getJson(memoryPath(chatId), { fallback: null, userId });
  return normalizeTimeline(stored, chatId);
}
async function saveTimeline(timeline, userId) {
  timeline.updatedAt = Date.now();
  await spindle.userStorage.setJson(memoryPath(timeline.chatId), timeline, { indent: 2, userId });
}
async function deleteTimeline(chatId, userId) {
  await spindle.userStorage.delete(memoryPath(chatId), userId).catch(() => void 0);
}

// src/backend.ts
var INTERCEPTOR_PRIORITY = 115;
var RECONCILE_DEBOUNCE_MS = 650;
var timelines = /* @__PURE__ */ new Map();
var settingsCache = /* @__PURE__ */ new Map();
var activeChats = /* @__PURE__ */ new Map();
var chatUsers = /* @__PURE__ */ new Map();
var activeConnectionByUser = /* @__PURE__ */ new Map();
var operations = /* @__PURE__ */ new Map();
var reconcileTimers = /* @__PURE__ */ new Map();
var abortControllers = /* @__PURE__ */ new Map();
var liveGenerationsByChat = /* @__PURE__ */ new Set();
var busyPhases = /* @__PURE__ */ new Map();
var recentRunsByUser = /* @__PURE__ */ new Map();
var lastPreviewByChat = /* @__PURE__ */ new Map();
var prevCompiledHashesByChat = /* @__PURE__ */ new Map();
var lastFrontendUserId = null;
function keyFor(userId, chatId) {
  return `${userId}:${chatId}`;
}
function asObject2(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function readStr(value, keys) {
  const obj = asObject2(value);
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return null;
}
function rememberChatUser(chatId, userId) {
  if (chatId && userId) chatUsers.set(chatId, userId);
}
function resolveUserId(chatId, eventUserId) {
  return eventUserId || (chatId ? chatUsers.get(chatId) : null) || lastFrontendUserId;
}
function hasPermission(id) {
  try {
    return spindle.permissions.has(id);
  } catch {
    return false;
  }
}
function currentPermissions() {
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
    worldBooks: hasPermission("world_books")
  };
}
function send(message, userId) {
  spindle.sendToFrontend(message, userId);
}
function pushRun(userId, run) {
  const list = recentRunsByUser.get(userId) ?? [];
  recentRunsByUser.set(userId, [run, ...list].slice(0, 20));
}
async function getSettings(userId) {
  const cached = settingsCache.get(userId);
  if (cached) return cached;
  const loaded = await loadSettings(userId);
  settingsCache.set(userId, loaded);
  return loaded;
}
async function getTimeline(chatId, userId) {
  const k = keyFor(userId, chatId);
  const cached = timelines.get(k);
  if (cached) return cached;
  const loaded = await loadTimeline(chatId, userId);
  timelines.set(k, loaded);
  return loaded;
}
async function getChatMessages(chatId) {
  if (!hasPermission("chat_mutation")) return [];
  const raw = await spindle.chat.getMessages(chatId);
  return raw.map((m, idx) => ({
    id: m.id,
    role: m.role === "assistant" || m.role === "system" ? m.role : "user",
    content: typeof m.content === "string" ? m.content : "",
    name: typeof m.name === "string" ? m.name : void 0,
    index_in_chat: typeof m.index_in_chat === "number" ? m.index_in_chat : idx,
    swipe_id: typeof m.swipe_id === "number" ? m.swipe_id : void 0,
    is_hidden: Boolean(m.is_hidden)
  }));
}
async function listConnections(userId) {
  if (!hasPermission("generation")) return [];
  const list = await spindle.connections.list(userId).catch(() => []);
  return list.map((c) => ({
    id: c.id,
    name: c.name,
    provider: c.provider,
    model: c.model,
    isDefault: c.is_default,
    hasApiKey: c.has_api_key
  }));
}
async function listDecisionConnections(userId) {
  if (!hasPermission("decisions") || typeof spindle.decisions?.listConnections !== "function") return [];
  const list = await spindle.decisions.listConnections({ userId }).catch(() => []);
  return list.map((c) => ({
    id: c.id,
    name: c.name,
    provider: c.provider,
    model: c.model,
    isDefault: c.is_default,
    hasApiKey: c.has_api_key
  }));
}
async function resolveFallbackConnectionId(userId, chatId) {
  if (chatId && hasPermission("chats") && hasPermission("generation")) {
    const chat = await spindle.chats.get(chatId, userId).catch(() => null);
    const pinned = typeof chat?.metadata?.connection_profile_id === "string" ? chat.metadata.connection_profile_id.trim() : "";
    if (pinned) return pinned;
  }
  return activeConnectionByUser.get(userId) ?? null;
}
async function readExternalPresentCast(chatId, enabled) {
  if (!enabled) return [];
  const candidates = ["lumi_state.state.current", "lumi_mind.state.current"];
  for (const endpoint of candidates) {
    try {
      const snapshot = await Promise.race([
        spindle.rpcPool.read(endpoint),
        new Promise((resolve) => setTimeout(() => resolve(null), 120))
      ]);
      const cast = extractPresentCastFromExternalSnapshot(snapshot, chatId);
      if (cast.length > 0) return cast;
    } catch {
    }
  }
  return [];
}
async function embedQueryBestEffort(queryText, timeline, settings, userId) {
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
        { signal: ctrl.signal }
      );
      return res.embeddings[0] ?? null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
async function refreshEmbeddingsForTimeline(timeline, settings, userId, signal) {
  if (!settings.embeddingsEnabled || !hasPermission("embeddings")) return;
  const items = [];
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
      { signal }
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
        updatedAt: now
      };
    }
  } catch {
  }
}
function publishRpcState(timeline) {
  spindle.rpcPool.sync("state.current", makeMemoryLumiStateSnapshot(timeline), { requires: [] });
}
function bumpCacheEpoch(chatId) {
  try {
    spindle.rpcPool.sync(`cache_epoch.${chatId}`, { epoch: `${Date.now()}` }, { requires: [] });
  } catch {
  }
}
async function buildFrontendState(userId, requestedChatId, characterId) {
  const active = activeChats.get(userId) ?? { chatId: null, characterId: null };
  const chatId = requestedChatId === void 0 ? active.chatId : requestedChatId;
  if (requestedChatId !== void 0 || characterId !== void 0) {
    activeChats.set(userId, { chatId: chatId ?? null, characterId: characterId ?? active.characterId });
  }
  const [settings, connections, decisionConnections, timeline] = await Promise.all([
    getSettings(userId),
    listConnections(userId),
    listDecisionConnections(userId),
    chatId ? getTimeline(chatId, userId) : Promise.resolve(null)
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
    busy: { working: Boolean(phase), phase }
  };
}
async function sendState(userId, chatId, characterId) {
  const state = await buildFrontendState(userId, chatId, characterId);
  send({ type: "state", state }, userId);
}
async function persistAndPublish(timeline, userId, pushToUi = true) {
  await saveTimeline(timeline, userId);
  if (activeChats.get(userId)?.chatId === timeline.chatId) {
    publishRpcState(timeline);
  }
  if (pushToUi) {
    await sendState(userId, timeline.chatId);
  }
}
function enqueue(userId, chatId, task) {
  const k = keyFor(userId, chatId);
  const prev = operations.get(k) ?? Promise.resolve();
  const next = prev.catch(() => void 0).then(task).finally(() => {
    if (operations.get(k) === next) operations.delete(k);
  });
  operations.set(k, next);
  return next;
}
function cancelScheduledReconcile(userId, chatId) {
  const k = keyFor(userId, chatId);
  const timer = reconcileTimers.get(k);
  if (timer) {
    clearTimeout(timer);
    reconcileTimers.delete(k);
  }
}
function cancelActiveWork(userId, chatId) {
  const k = keyFor(userId, chatId);
  const ctrl = abortControllers.get(k);
  if (ctrl) {
    ctrl.abort();
    abortControllers.delete(k);
  }
}
function scheduleReconcile(userId, chatId, delayMs = RECONCILE_DEBOUNCE_MS, forceSync = false) {
  const k = keyFor(userId, chatId);
  cancelScheduledReconcile(userId, chatId);
  const timer = setTimeout(() => {
    reconcileTimers.delete(k);
    void enqueue(userId, chatId, () => reconcileChat(userId, chatId, { forceSync }));
  }, delayMs);
  reconcileTimers.set(k, timer);
}
async function reconcileChat(userId, chatId, options) {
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
  const allowLlm = hasPermission("generation") && (options?.forceSync || options?.rebuild || options?.forceSeal || options?.forceConsolidate || timeline.updateMode !== "manual");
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
    const decisionsReady = settings.decisionsEnabled && hasPermission("decisions") && typeof spindle.decisions?.evaluate === "function";
    const isWindowed = timeline.updateMode === "windowed" && !options?.forceSync && !options?.rebuild;
    if (isWindowed && decisionsReady && settings.sealOnSceneShifts) {
      const transcript = selectTranscriptMessages(messages);
      const covered = /* @__PURE__ */ new Set([
        ...(timeline.volumes ?? []).flatMap((v) => v.sourceMessageIds),
        ...timeline.arcs.flatMap((a) => a.sourceMessageIds),
        ...timeline.chapters.flatMap((c) => c.sourceMessageIds)
      ]);
      const uncovered = transcript.filter((m) => !covered.has(m.id));
      const eligible = uncovered.slice(0, Math.max(0, uncovered.length - settings.verbatimTailMessages));
      if (eligible.length >= settings.minChapterMessages && eligible.length < settings.maxChapterMessages) {
        const boundaryMsg = eligible[eligible.length - 1];
        const alreadyMarked = timeline.events.some(
          (ev) => ev.kind === "scene_shift" && ev.evidence.messageId === boundaryMsg.id
        );
        if (boundaryMsg && !alreadyMarked) {
          busyPhases.set(k, "Checking scene boundary via Decision model\u2026");
          await sendState(userId, chatId);
          const { verdict, run } = await evaluateMemoryDecisions({
            userId,
            settings,
            priorContextMessages: eligible.slice(0, -1),
            candidateMessages: [boundaryMsg],
            askSceneBoundary: true,
            askWorthExtracting: false,
            signal: ctrl.signal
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
                excerpt: boundaryMsg.content.slice(0, 120)
              },
              payload: { mood: "scene transition" }
            });
            timeline.reduced = reduceLedger(timeline);
          }
        }
      }
    }
    const windowCandidate = isWindowed ? selectSealCandidate(timeline, messages, settings) : null;
    if (isWindowed && !windowCandidate) {
      timeline.health = timeline.pendingMessageCount > 0 ? "waiting" : "ready";
      await persistAndPublish(timeline, userId);
      return;
    }
    const lagMessages = timeline.updateMode === "lagged" && !options?.forceSync && !options?.rebuild ? Math.max(1, timeline.updateLagTurns) * 2 : 0;
    const eligiblePending = isWindowed && windowCandidate ? report.pendingMessages.filter((m) => windowCandidate.messages.some((cm) => cm.id === m.id)) : lagMessages > 0 && report.pendingMessages.length > lagMessages ? report.pendingMessages.slice(0, report.pendingMessages.length - lagMessages) : lagMessages > 0 ? [] : report.pendingMessages;
    if (settings.autoExtractEvents && eligiblePending.length > 0 && !options?.forceSeal && !options?.forceConsolidate) {
      const batchSize = settings.extractionBatchSize;
      const transcript = selectTranscriptMessages(messages);
      for (let i = 0; i < eligiblePending.length; i += batchSize) {
        ctrl.signal.throwIfAborted();
        const batch = eligiblePending.slice(i, i + batchSize);
        if (decisionsReady && (settings.decisionSkipFiller || settings.sealOnSceneShifts) && !isWindowed && !options?.rebuild) {
          const firstIdx = transcript.findIndex((m) => m.id === batch[0].id);
          const priorCtx = firstIdx > 0 ? transcript.slice(Math.max(0, firstIdx - 4), firstIdx) : [];
          busyPhases.set(k, `Decision gate (${Math.min(i + batch.length, eligiblePending.length)}/${eligiblePending.length})\u2026`);
          await sendState(userId, chatId);
          const { verdict, run: decRun } = await evaluateMemoryDecisions({
            userId,
            settings,
            priorContextMessages: priorCtx,
            candidateMessages: batch,
            askSceneBoundary: settings.sealOnSceneShifts,
            askWorthExtracting: settings.decisionSkipFiller,
            signal: ctrl.signal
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
                  excerpt: shiftMsg.content.slice(0, 120)
                },
                payload: { mood: "scene transition" }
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
        busyPhases.set(k, `Extracting ledger events (${Math.min(i + batch.length, eligiblePending.length)}/${eligiblePending.length})\u2026`);
        await sendState(userId, chatId);
        const { events, run } = await extractLedgerEvents({
          userId,
          chatId,
          timeline,
          batch,
          settings,
          fallbackConnectionId,
          signal: ctrl.signal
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
    if (settings.autoSealChapters || options?.forceSeal) {
      let guard = 0;
      while (guard < 4) {
        ctrl.signal.throwIfAborted();
        const candidate = selectSealCandidate(timeline, messages, settings, { forceManual: Boolean(options?.forceSeal && guard === 0) });
        if (!candidate) break;
        guard += 1;
        busyPhases.set(k, `Sealing chapter (${candidate.messages.length} messages)\u2026`);
        await sendState(userId, chatId);
        const { result, run } = await sealChapterWithController({
          userId,
          chatId,
          timeline,
          candidate,
          settings,
          fallbackConnectionId,
          signal: ctrl.signal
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
          entities: result.entities
        });
        timeline.chapters.push(chapter);
        timeline.revision += 1;
        bumpCacheEpoch(chatId);
        await persistAndPublish(timeline, userId, false);
        if (options?.forceSeal) break;
      }
    }
    if (settings.autoConsolidateArcs || options?.forceConsolidate) {
      let guard = 0;
      while (guard < 3) {
        ctrl.signal.throwIfAborted();
        const arcCandidate = selectArcCandidate(timeline, settings, { forceManual: Boolean(options?.forceConsolidate && guard === 0) });
        if (!arcCandidate) break;
        guard += 1;
        busyPhases.set(k, `Consolidating ${arcCandidate.chapters.length} chapters into Arc\u2026`);
        await sendState(userId, chatId);
        const { result, run } = await consolidateArcWithController({
          userId,
          chatId,
          timeline,
          candidate: arcCandidate,
          settings,
          fallbackConnectionId,
          signal: ctrl.signal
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
          summary: result.summary
        });
        timeline.arcs.push(arc);
        timeline.revision += 1;
        bumpCacheEpoch(chatId);
        await persistAndPublish(timeline, userId, false);
        if (options?.forceConsolidate) break;
      }
    }
    if (settings.autoConsolidateVolumes) {
      let guard = 0;
      while (guard < 2) {
        ctrl.signal.throwIfAborted();
        const volCandidate = selectVolumeCandidate(timeline, settings);
        if (!volCandidate) break;
        guard += 1;
        busyPhases.set(k, `Consolidating ${volCandidate.arcs.length} arcs into Volume\u2026`);
        await sendState(userId, chatId);
        const { result, run } = await consolidateVolumeWithController({
          userId,
          chatId,
          timeline,
          candidate: volCandidate,
          settings,
          fallbackConnectionId,
          signal: ctrl.signal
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
          summary: result.summary
        });
        timeline.volumes = [...timeline.volumes ?? [], volume];
        timeline.revision += 1;
        bumpCacheEpoch(chatId);
        await persistAndPublish(timeline, userId, false);
      }
    }
    if (settings.embeddingsEnabled && hasPermission("embeddings")) {
      busyPhases.set(k, "Refreshing semantic index\u2026");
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
    await sendState(userId, chatId).catch(() => void 0);
  }
}
async function buildLivePreview(userId, chatId) {
  const [timeline, settings, rawMessages] = await Promise.all([
    getTimeline(chatId, userId),
    getSettings(userId),
    getChatMessages(chatId)
  ]);
  const transcript = selectTranscriptMessages(rawMessages);
  const simulatedMessages = [
    { role: "system", content: "[Host System Prompt / Character Card]" },
    ...transcript.map((m) => ({
      role: m.role,
      name: m.name,
      content: m.content,
      __isChatHistory: true,
      sourceMessageId: m.id,
      sourceIndexInChat: m.index_in_chat ?? 0
    }))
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
    previousCompiledMessageTokens: prev?.tokens ?? null
  });
  lastPreviewByChat.set(keyFor(userId, chatId), compiled.preview);
  return compiled.preview;
}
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
      "hash_pinned_forks"
    ],
    endpoints: { state: `${EXTENSION_ID}.state.current` },
    channels: [
      {
        endpoint: `${EXTENSION_ID}.state.current`,
        schema: "lumi_state.snapshot.v1",
        visibility: "public",
        requires: [],
        mode: "sync"
      }
    ]
  },
  { requires: [] }
);
publishRpcState(null);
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
    const tailText = messages.filter((m) => m.__isChatHistory || typeof m.sourceMessageId === "string").slice(-3).map((m) => typeof m.content === "string" ? m.content : "").join("\n");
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
      previousPrefixBoundary: prev?.prefixBoundary ?? null
    });
    lastPreviewByChat.set(k, compiled.preview);
    if (!context.isDryRun) {
      const isPrefixCacheHit = prev ? compiled.previousPrefixPreserved && timeline.cache.lastChronicleSignature === compiled.chronicleSignature : false;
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
        reasonOverride: !prev ? "cold_start" : isPrefixCacheHit ? "cache_hit" : void 0
      });
      prevCompiledHashesByChat.set(k, {
        hashes: compiled.compiledMessageHashes,
        tokens: compiled.compiledMessageTokens,
        prefixBoundary: compiled.prefixBoundary
      });
      void saveTimeline(timeline, userId).catch(() => void 0);
    }
    return {
      messages: compiled.messages,
      breakdown: compiled.breakdown
    };
  } catch (error) {
    spindle.log.warn(`LumiMemory interceptor degraded safely: ${error instanceof Error ? error.message : String(error)}`);
    return messages;
  }
}, INTERCEPTOR_PRIORITY);
var onEvent = spindle.on;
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
for (const evName of ["MESSAGE_EDITED", "MESSAGE_DELETED", "MESSAGE_SWIPED", "SWIPE_EDITED"]) {
  onEvent(evName, (payload, eventUserId) => {
    const chatId = readStr(payload, ["chatId", "chat_id"]) ?? readStr(asObject2(payload).message, ["chatId", "chat_id"]);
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
      getChatMessages(forkedChatId)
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
  const msg = payload;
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
      const merged = normalizeSettings({ ...await getSettings(userId), ...msg.settings });
      const res = await testControllerConnection({
        userId,
        chatId: msg.chatId,
        settings: merged,
        fallbackConnectionId: await resolveFallbackConnectionId(userId, msg.chatId)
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
        error: res.ok ? null : res.message
      });
      send({ type: "test_controller_result", requestId: msg.requestId, ...res }, userId);
      await sendState(userId, msg.chatId);
      return;
    }
    if (msg.type === "test_decisions") {
      if (!hasPermission("decisions")) throw new Error("Decisions permission is required to test a Decision model.");
      const merged = normalizeSettings({ ...await getSettings(userId), ...msg.settings });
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
        error: res.ok ? null : res.message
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
        let imported;
        if (msg.mode === "checkpoint") {
          imported = parseArchive(msg.archive);
          imported.chatId = msg.chatId;
          imported.active = true;
          imported.paused = false;
          for (const c of imported.chapters) c.locked = true;
          for (const a of imported.arcs) a.locked = true;
          imported.events = [];
          imported.analyzedMessageHashes = {};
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
        userId
      );
      let entryCount = 0;
      for (const vol of [...timeline.volumes ?? []].sort((a, b) => a.number - b.number)) {
        await spindle.world_books.entries.create(
          book.id,
          {
            comment: `Volume ${vol.number}: ${vol.title}`,
            key: vol.entities.length > 0 ? vol.entities : [`volume ${vol.number}`],
            content: renderVolumeBlock(vol, settings.chronicleBlockHeader),
            constant: true,
            disabled: false,
            order_value: 50 + vol.number
          },
          userId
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
            order_value: 100 + arc.number
          },
          userId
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
            order_value: 200 + chap.number
          },
          userId
        );
        entryCount += 1;
      }
      for (const anchor of Object.values(timeline.reduced.anchors).filter((a) => a.status === "active")) {
        await spindle.world_books.entries.create(
          book.id,
          {
            comment: `Anchor [${anchor.kind}]: ${anchor.quote.slice(0, 48)}`,
            key: anchor.entities.length > 0 ? anchor.entities : [anchor.kind],
            content: `"${anchor.quote}"${anchor.note ? ` \u2014 ${anchor.note}` : ""}`,
            constant: anchor.pinned,
            disabled: false,
            order_value: 300
          },
          userId
        );
        entryCount += 1;
      }
      send({ type: "worldbook_exported", requestId: msg.requestId, worldBookId: book.id, worldBookName: book.name, entryCount }, userId);
      send({ type: "notice", tone: "success", message: `Exported ${entryCount} entries to World Book "${book.name}".` }, userId);
      return;
    }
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
          timeline.health = timeline.paused ? "paused" : timeline.pendingMessageCount > 0 ? "waiting" : "ready";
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
        const collection = msg.itemKind === "fact" ? timeline.reduced.facts : msg.itemKind === "thread" ? timeline.reduced.threads : msg.itemKind === "secret" ? timeline.reduced.secrets : msg.itemKind === "relation" ? timeline.reduced.relations : timeline.reduced.anchors;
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
          updatedAt: Date.now()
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
spindle.log.info(`LumiMemory v${EXTENSION_VERSION} loaded \u2014 cache-native event-sourced chronicle ready.`);
