export const EXTENSION_ID = "lumi_memory" as const;
export const EXTENSION_VERSION = "1.0.0" as const;
export const SCHEMA_VERSION = 1 as const;

export type LedgerUpdateMode = "immediate" | "lagged" | "windowed" | "manual";
export type InjectionPlacement = "late_tail" | "before_verbatim" | "system_top";
export type TimelineHealth = "inactive" | "ready" | "working" | "waiting" | "paused" | "error";

export interface ChatMessageLike {
  id: string;
  role: "system" | "user" | "assistant";
  content: string;
  name?: string;
  index_in_chat?: number;
  swipe_id?: number;
  is_hidden?: boolean;
}

export interface EvidenceRef {
  messageId: string;
  messageIndex: number;
  contentHash: string;
  excerpt: string;
}

export type FactCategory = "world" | "character" | "event" | "object" | "location" | "rule";
export type FactStatus = "active" | "superseded" | "retracted";

export interface LedgerFact {
  id: string;
  text: string;
  category: FactCategory;
  entities: string[];
  status: FactStatus;
  supersededBy: string | null;
  confidence: number;
  pinned: boolean;
  locked: boolean;
  manual: boolean;
  evidence: EvidenceRef | null;
  createdAt: number;
  updatedAt: number;
}

export type ThreadStatus = "open" | "resolved" | "abandoned";
export type ThreadUrgency = "low" | "medium" | "high";

export interface LedgerThread {
  id: string;
  title: string;
  summary: string;
  entities: string[];
  status: ThreadStatus;
  urgency: ThreadUrgency;
  pinned: boolean;
  locked: boolean;
  manual: boolean;
  evidence: EvidenceRef | null;
  createdAt: number;
  updatedAt: number;
}

export type SecretStatus = "active" | "revealed" | "obsolete";

export interface FalseBeliefEntry {
  actor: string;
  belief: string;
}

export interface LedgerSecret {
  id: string;
  summary: string;
  entities: string[];
  knownBy: string[];
  concealedFrom: string[];
  falseBeliefs: FalseBeliefEntry[];
  status: SecretStatus;
  pinned: boolean;
  locked: boolean;
  manual: boolean;
  evidence: EvidenceRef | null;
  createdAt: number;
  updatedAt: number;
}

export type RelationStatus = "active" | "ended";

export interface LedgerRelation {
  id: string;
  from: string;
  to: string;
  stance: string;
  summary: string;
  status: RelationStatus;
  pinned: boolean;
  locked: boolean;
  manual: boolean;
  evidence: EvidenceRef | null;
  createdAt: number;
  updatedAt: number;
}

export type AnchorKind = "vow" | "nickname" | "injury" | "item" | "hook" | "quote";
export type AnchorStatus = "active" | "resolved";

export interface VerbatimAnchor {
  id: string;
  kind: AnchorKind;
  quote: string;
  note: string;
  entities: string[];
  status: AnchorStatus;
  pinned: boolean;
  locked: boolean;
  manual: boolean;
  evidence: EvidenceRef | null;
  createdAt: number;
  updatedAt: number;
}

export interface SceneSnapshot {
  location: string;
  timeCue: string;
  presentCast: string[];
  mood: string;
  updatedAt: number;
  sourceMessageId: string | null;
  sourceMessageIndex: number;
}

export type LedgerEventKind =
  | "add_fact"
  | "supersede_fact"
  | "retract_fact"
  | "open_thread"
  | "update_thread"
  | "resolve_thread"
  | "abandon_thread"
  | "set_secret"
  | "reveal_secret"
  | "set_relation"
  | "add_anchor"
  | "resolve_anchor"
  | "scene_shift";

export interface LedgerEvent {
  id: string;
  kind: LedgerEventKind;
  targetId: string | null;
  evidence: EvidenceRef;
  timestamp: number;
  payload: Record<string, unknown>;
}

export type ManualItemKind = "fact" | "thread" | "secret" | "relation" | "anchor";

export interface ManualOverride {
  id: string;
  itemKind: ManualItemKind;
  itemId: string;
  op: "upsert" | "patch" | "delete";
  data: Record<string, unknown>;
  updatedAt: number;
}

export type ChapterSealReason = "scene_shift" | "window_cap" | "manual";

export interface ChapterRecord {
  id: string;
  number: number;
  title: string;
  deltaSummary: string;
  sourceMessageIds: string[];
  sourceFingerprints: Record<string, string>;
  startMessageIndex: number;
  endMessageIndex: number;
  anchorIds: string[];
  entities: string[];
  sealReason: ChapterSealReason;
  rawTokens: number;
  compressedTokens: number;
  consolidatedIntoArcId: string | null;
  locked: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ArcRecord {
  id: string;
  number: number;
  title: string;
  summary: string;
  chapterIds: string[];
  sourceMessageIds: string[];
  startMessageIndex: number;
  endMessageIndex: number;
  preservedAnchorIds: string[];
  entities: string[];
  rawTokens: number;
  compressedTokens: number;
  consolidatedIntoVolumeId: string | null;
  locked: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface VolumeRecord {
  id: string;
  number: number;
  title: string;
  summary: string;
  arcIds: string[];
  sourceMessageIds: string[];
  startMessageIndex: number;
  endMessageIndex: number;
  preservedAnchorIds: string[];
  entities: string[];
  rawTokens: number;
  compressedTokens: number;
  locked: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface EmbeddingRecord {
  key: string;
  textHash: string;
  vector: number[];
  model: string;
  updatedAt: number;
}

export interface ReducedLedgerState {
  facts: Record<string, LedgerFact>;
  threads: Record<string, LedgerThread>;
  secrets: Record<string, LedgerSecret>;
  relations: Record<string, LedgerRelation>;
  anchors: Record<string, VerbatimAnchor>;
  scene: SceneSnapshot;
  invalidatedEventCount: number;
  activeEventCount: number;
}

export type CacheEventReason =
  | "cold_start"
  | "cache_hit"
  | "chapter_sealed"
  | "arc_consolidated"
  | "volume_consolidated"
  | "history_edited"
  | "prefix_changed";

export interface CacheTurnTelemetry {
  capturedAt: number;
  prefixHash: string;
  prefixChars: number;
  totalPromptChars: number;
  cachedPrefixRatio: number;
  reason: CacheEventReason;
  rawHistoryTokens: number;
  compiledChronicleTokens: number;
  dynamicRecallTokens: number;
  compressionRatio: number;
  splicedVolumeCount: number;
  splicedArcCount: number;
  splicedChapterCount: number;
  verbatimMessageCount: number;
}

export interface CacheStabilitySummary {
  totalTurns: number;
  cacheHits: number;
  hitRate: number;
  lastPrefixHash: string | null;
  lastChronicleSignature: string | null;
  lastTurn: CacheTurnTelemetry | null;
  recentTurns: CacheTurnTelemetry[];
}

export interface LedgerTimelineV1 {
  schemaVersion: typeof SCHEMA_VERSION;
  chatId: string;
  active: boolean;
  paused: boolean;
  revision: number;
  updateMode: LedgerUpdateMode;
  updateLagTurns: number;
  events: LedgerEvent[];
  manualOverrides: ManualOverride[];
  analyzedMessageHashes: Record<string, string>;
  chapters: ChapterRecord[];
  arcs: ArcRecord[];
  volumes: VolumeRecord[];
  embeddings: Record<string, EmbeddingRecord>;
  reduced: ReducedLedgerState;
  cache: CacheStabilitySummary;
  health: TimelineHealth;
  error: string | null;
  pendingMessageCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface LumiMemorySettings {
  controllerConnectionId: string | null;
  controllerModel: string;
  controllerTemperature: number;
  controllerTimeoutSeconds: number;
  controllerRequestsPerMinute: number;
  disableControllerReasoning: boolean;
  autoActivateNewChats: boolean;
  autoExtractEvents: boolean;
  autoSealChapters: boolean;
  autoConsolidateArcs: boolean;
  autoConsolidateVolumes: boolean;
  extractionBatchSize: number;
  verbatimTailMessages: number;
  minChapterMessages: number;
  maxChapterMessages: number;
  sealOnSceneShifts: boolean;
  chaptersPerArc: number;
  arcsPerVolume: number;
  chronicleRole: "system" | "assistant" | "user";
  injectionPlacement: InjectionPlacement;
  lateTailDepth: number;
  dynamicTokenBudget: number;
  maxFactsInRecall: number;
  maxThreadsInRecall: number;
  maxRelationsInRecall: number;
  maxAnchorsInRecall: number;
  epistemicStrictMode: boolean;
  embeddingsEnabled: boolean;
  lumiStateInterop: boolean;
  decisionsEnabled: boolean;
  decisionConnectionId: string | null;
  decisionModel: string;
  decisionConfidenceFloor: number;
  decisionSceneBreaks: boolean;
  decisionSkipFiller: boolean;
  chronicleBlockHeader: string;
  dynamicBlockHeader: string;
}

export interface PermissionState {
  generation: boolean;
  interceptor: boolean;
  chats: boolean;
  chatMutation: boolean;
  characters: boolean;
  personas: boolean;
  uiPanels: boolean;
  embeddings: boolean;
  decisions: boolean;
  worldBooks: boolean;
}

export interface DecisionConnectionOption {
  id: string;
  name: string;
  provider: string;
  model: string;
  isDefault: boolean;
  hasApiKey: boolean;
}

export interface ConnectionOption {
  id: string;
  name: string;
  provider: string;
  model: string;
  isDefault: boolean;
  hasApiKey: boolean;
}

export interface ControllerRunRecord {
  id: string;
  operation: "extract" | "seal_chapter" | "consolidate_arc" | "consolidate_volume" | "decision" | "test";
  startedAt: number;
  durationMs: number;
  ok: boolean;
  provider: string | null;
  model: string | null;
  structuredSource: "tool" | "content_json" | "reasoning_json" | "none";
  inputTokens: number | null;
  summary: string;
  error: string | null;
}

export interface SelectedRecallDebug {
  presentCast: string[];
  includedFacts: Array<{ id: string; score: number; text: string }>;
  includedThreads: Array<{ id: string; score: number; title: string }>;
  includedSecrets: Array<{ id: string; score: number; summary: string; knownBy: string[] }>;
  omittedSecretCount: number;
  includedRelations: Array<{ id: string; score: number; label: string }>;
  includedAnchors: Array<{ id: string; score: number; quote: string }>;
}

export interface PromptCompilationPreview {
  chatId: string;
  revision: number;
  capturedAt: number;
  active: boolean;
  reason: string | null;
  splicedVolumes: Array<{ id: string; number: number; title: string; summary: string; tokens: number }>;
  splicedArcs: Array<{ id: string; number: number; title: string; summary: string; tokens: number }>;
  splicedChapters: Array<{ id: string; number: number; title: string; summary: string; tokens: number }>;
  dynamicBlock: string | null;
  dynamicTokens: number;
  dynamicPlacement: InjectionPlacement;
  dynamicInsertIndex: number | null;
  rawHistoryTokens: number;
  compiledChronicleTokens: number;
  compressionRatio: number;
  prefixHash: string;
  estimatedCacheRatio: number;
  recallDebug: SelectedRecallDebug;
}

export interface LedgerArchiveV1 {
  format: "lumi_memory.archive.v1";
  schemaVersion: typeof SCHEMA_VERSION;
  exportedAt: number;
  sourceChatId: string;
  timeline: LedgerTimelineV1;
}

export interface FrontendState {
  extensionVersion: string;
  activeChatId: string | null;
  activeCharacterId: string | null;
  permissions: PermissionState;
  settings: LumiMemorySettings;
  connections: ConnectionOption[];
  decisionConnections: DecisionConnectionOption[];
  timeline: LedgerTimelineV1 | null;
  lastPreview: PromptCompilationPreview | null;
  recentRuns: ControllerRunRecord[];
  busy: {
    working: boolean;
    phase: string | null;
  };
}

export type FrontendToBackend =
  | { type: "ready"; chatId: string | null; characterId: string | null; activeConnectionId?: string | null }
  | { type: "refresh"; chatId: string | null; characterId: string | null; activeConnectionId?: string | null }
  | { type: "connection_context"; activeConnectionId: string | null }
  | { type: "activate"; chatId: string }
  | { type: "deactivate"; chatId: string }
  | { type: "pause"; chatId: string; paused: boolean }
  | { type: "clear_error"; chatId: string }
  | { type: "set_update_policy"; chatId: string; mode: LedgerUpdateMode; lagTurns?: number }
  | { type: "sync_now"; chatId: string }
  | { type: "rebuild"; chatId: string }
  | { type: "seal_chapter_now"; chatId: string }
  | { type: "consolidate_arc_now"; chatId: string }
  | { type: "edit_chapter"; chatId: string; chapterId: string; title: string; deltaSummary: string; locked: boolean }
  | { type: "delete_chapter"; chatId: string; chapterId: string }
  | { type: "edit_arc"; chatId: string; arcId: string; title: string; summary: string; locked: boolean }
  | { type: "delete_arc"; chatId: string; arcId: string }
  | { type: "upsert_item"; chatId: string; itemKind: ManualItemKind; itemId?: string; data: Record<string, unknown> }
  | { type: "toggle_item_flag"; chatId: string; itemKind: ManualItemKind; itemId: string; field: "pinned" | "locked" }
  | { type: "set_item_status"; chatId: string; itemKind: ManualItemKind; itemId: string; status: string }
  | { type: "delete_item"; chatId: string; itemKind: ManualItemKind; itemId: string }
  | { type: "update_scene"; chatId: string; location: string; timeCue: string; presentCast: string[]; mood: string }
  | { type: "preview_prompt"; requestId: string; chatId: string }
  | { type: "test_controller"; requestId: string; chatId: string | null; settings: Partial<LumiMemorySettings> }
  | { type: "test_decisions"; requestId: string; settings: Partial<LumiMemorySettings> }
  | { type: "save_settings"; requestId: string; chatId: string | null; patch: Partial<LumiMemorySettings> }
  | { type: "export_archive"; requestId: string; chatId: string }
  | { type: "import_archive"; requestId: string; chatId: string; archive: unknown; mode: "full" | "checkpoint" }
  | { type: "export_worldbook"; requestId: string; chatId: string; name?: string };

export type BackendToFrontend =
  | { type: "state"; state: FrontendState }
  | { type: "notice"; tone: "info" | "success" | "warning" | "error"; message: string }
  | { type: "error"; message: string }
  | { type: "preview_result"; requestId: string; preview: PromptCompilationPreview }
  | { type: "test_controller_result"; requestId: string; ok: boolean; message: string; durationMs: number; provider: string | null; model: string | null }
  | { type: "test_decisions_result"; requestId: string; ok: boolean; message: string; durationMs: number; model: string | null }
  | { type: "settings_saved"; requestId: string; settings: LumiMemorySettings }
  | { type: "archive_export"; requestId: string; archive: LedgerArchiveV1 }
  | { type: "worldbook_exported"; requestId: string; worldBookId: string; worldBookName: string; entryCount: number }
  | { type: "request_error"; requestId: string; message: string };
