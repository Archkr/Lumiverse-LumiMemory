import { estimateTokens, messageContentHash, selectTranscriptMessages, uniqueStrings } from "./engine";
import type {
  ArcRecord,
  ChapterRecord,
  ChapterSealReason,
  ChatMessageLike,
  LedgerTimelineV1,
  LumiMemorySettings,
  VerbatimAnchor,
  VolumeRecord,
} from "./types";

export interface SealCandidate {
  messages: ChatMessageLike[];
  sealReason: ChapterSealReason;
  startMessageIndex: number;
  endMessageIndex: number;
}

export interface ArcCandidate {
  chapters: ChapterRecord[];
  preservedAnchors: VerbatimAnchor[];
}

export interface VolumeCandidate {
  arcs: ArcRecord[];
  preservedAnchors: VerbatimAnchor[];
}

export function coveredMessageIdSet(timeline: Pick<LedgerTimelineV1, "chapters" | "arcs" | "volumes">): Set<string> {
  const covered = new Set<string>();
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

export function unconsolidatedArcs(timeline: Pick<LedgerTimelineV1, "arcs">): ArcRecord[] {
  return timeline.arcs
    .filter((arc) => !arc.consolidatedIntoVolumeId)
    .sort((a, b) => a.number - b.number);
}

export function unconsolidatedChapters(timeline: Pick<LedgerTimelineV1, "chapters">): ChapterRecord[] {
  return timeline.chapters
    .filter((chapter) => !chapter.consolidatedIntoArcId)
    .sort((a, b) => a.number - b.number);
}

/**
 * Scene-boundary-aware chapter selection:
 * Keeps the most recent `verbatimTailMessages` completely untouched.
 * Among uncovered older messages, looks for a recorded `scene_shift` boundary inside
 * `[minChapterMessages, maxChapterMessages]` so chapters seal at actual narrative scene
 * breaks instead of slicing mid-dialogue. Falls back to `maxChapterMessages` only when
 * no scene shift occurred within the band.
 */
export function selectSealCandidate(
  timeline: LedgerTimelineV1,
  rawMessages: readonly ChatMessageLike[],
  settings: LumiMemorySettings,
  options?: { forceManual?: boolean },
): SealCandidate | null {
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
      endMessageIndex: slice[slice.length - 1].index_in_chat ?? 0,
    };
  }

  // Gather message IDs where a scene_shift event was observed (when scene-boundary sealing is enabled).
  const sceneShiftIds = settings.sealOnSceneShifts
    ? new Set(timeline.events.filter((ev) => ev.kind === "scene_shift").map((ev) => ev.evidence.messageId))
    : new Set<string>();

  // Look for the latest scene_shift strictly inside [minChapterMessages, maxChapterMessages]
  // where `eligible[count]` begins the *next* scene, so we seal messages [0 .. count-1]
  // right before the new scene starts.
  const maxIndex = Math.min(eligible.length, settings.maxChapterMessages);
  let boundaryCount: number | null = null;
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
      endMessageIndex: slice[slice.length - 1].index_in_chat ?? 0,
    };
  }

  if (eligible.length >= settings.maxChapterMessages) {
    const slice = eligible.slice(0, settings.maxChapterMessages);
    return {
      messages: slice,
      sealReason: "window_cap",
      startMessageIndex: slice[0].index_in_chat ?? 0,
      endMessageIndex: slice[slice.length - 1].index_in_chat ?? 0,
    };
  }

  return null;
}

export function buildChapterRecord(input: {
  timeline: LedgerTimelineV1;
  candidate: SealCandidate;
  title: string;
  deltaSummary: string;
  entities: string[];
  anchorIds?: string[];
}): ChapterRecord {
  const { timeline, candidate } = input;
  const now = Date.now();
  const nextNumber = timeline.chapters.reduce((max, c) => Math.max(max, c.number), 0) + 1;
  const sourceFingerprints: Record<string, string> = {};
  let rawTokens = 0;
  for (const msg of candidate.messages) {
    sourceFingerprints[msg.id] = messageContentHash(msg);
    rawTokens += estimateTokens(msg.content);
  }
  const sourceSet = new Set(candidate.messages.map((m) => m.id));
  const discoveredAnchorIds = Object.values(timeline.reduced.anchors)
    .filter((anchor) => anchor.evidence && sourceSet.has(anchor.evidence.messageId))
    .map((anchor) => anchor.id);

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
    anchorIds: uniqueStrings([...(input.anchorIds ?? []), ...discoveredAnchorIds]),
    entities: uniqueStrings(input.entities),
    sealReason: candidate.sealReason,
    rawTokens,
    compressedTokens: estimateTokens(deltaSummary),
    consolidatedIntoArcId: null,
    locked: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function selectArcCandidate(
  timeline: LedgerTimelineV1,
  settings: LumiMemorySettings,
  options?: { forceManual?: boolean },
): ArcCandidate | null {
  const open = unconsolidatedChapters(timeline);
  const minNeeded = options?.forceManual ? 2 : settings.chaptersPerArc;
  if (open.length < minNeeded) return null;

  const batch = open.slice(0, options?.forceManual ? Math.min(open.length, settings.chaptersPerArc) : settings.chaptersPerArc);
  const anchorIdSet = new Set(batch.flatMap((c) => c.anchorIds));
  // Preserve every still-active verbatim anchor from those chapters untouched across the rollup!
  const preservedAnchors = Object.values(timeline.reduced.anchors).filter(
    (anchor) => anchor.status === "active" && anchorIdSet.has(anchor.id),
  );
  return { chapters: batch, preservedAnchors };
}

export function buildArcRecord(input: {
  timeline: LedgerTimelineV1;
  candidate: ArcCandidate;
  title: string;
  summary: string;
}): ArcRecord {
  const { timeline, candidate } = input;
  const now = Date.now();
  const nextNumber = timeline.arcs.reduce((max, a) => Math.max(max, a.number), 0) + 1;
  const summary = input.summary.trim();
  const sourceMessageIds = candidate.chapters.flatMap((c) => c.sourceMessageIds);
  const rawTokens = candidate.chapters.reduce((sum, c) => sum + c.rawTokens, 0);
  const entities = uniqueStrings(candidate.chapters.flatMap((c) => c.entities));
  const preservedAnchorIds = candidate.preservedAnchors.map((a) => a.id);

  const arc: ArcRecord = {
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
    updatedAt: now,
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

export function selectVolumeCandidate(
  timeline: LedgerTimelineV1,
  settings: LumiMemorySettings,
  options?: { forceManual?: boolean },
): VolumeCandidate | null {
  const open = unconsolidatedArcs(timeline);
  const minNeeded = options?.forceManual ? 2 : settings.arcsPerVolume;
  if (open.length < minNeeded) return null;

  const batch = open.slice(0, options?.forceManual ? Math.min(open.length, settings.arcsPerVolume) : settings.arcsPerVolume);
  const anchorIdSet = new Set(batch.flatMap((a) => a.preservedAnchorIds));
  const preservedAnchors = Object.values(timeline.reduced.anchors).filter(
    (anchor) => anchor.status === "active" && anchorIdSet.has(anchor.id),
  );
  return { arcs: batch, preservedAnchors };
}

export function buildVolumeRecord(input: {
  timeline: LedgerTimelineV1;
  candidate: VolumeCandidate;
  title: string;
  summary: string;
}): VolumeRecord {
  const { timeline, candidate } = input;
  const now = Date.now();
  const nextNumber = (timeline.volumes ?? []).reduce((max, v) => Math.max(max, v.number), 0) + 1;
  const summary = input.summary.trim();
  const sourceMessageIds = candidate.arcs.flatMap((a) => a.sourceMessageIds);
  const rawTokens = candidate.arcs.reduce((sum, a) => sum + a.rawTokens, 0);
  const entities = uniqueStrings(candidate.arcs.flatMap((a) => a.entities));
  const preservedAnchorIds = candidate.preservedAnchors.map((a) => a.id);

  const volume: VolumeRecord = {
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
    updatedAt: now,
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
