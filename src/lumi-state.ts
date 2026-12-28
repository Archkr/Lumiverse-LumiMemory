import { EXTENSION_ID, EXTENSION_VERSION, type LedgerTimelineV1 } from "./types";

export const LUMI_STATE_PROTOCOL = "lumi_state.v1" as const;
export const LUMI_STATE_SCHEMA_VERSION = 1 as const;
export const LUMI_MEMORY_STATE_ENDPOINT = `${EXTENSION_ID}.state.current` as const;

export interface LumiStateSnapshotV1 {
  protocol: typeof LUMI_STATE_PROTOCOL;
  schemaVersion: typeof LUMI_STATE_SCHEMA_VERSION;
  source: {
    extensionId: string;
    extensionVersion: string;
    endpoint: string;
  };
  chatId: string | null;
  revision: number;
  freshness: "fresh" | "stale" | "unavailable";
  generatedAt: number;
  updatedAt: number | null;
  visibility: "public";
  state: {
    locations: Array<{ id: string; name: string; current: boolean; provenance: Record<string, unknown> }>;
    times: Array<{ id: string; label: string; current: boolean; provenance: Record<string, unknown> }>;
    cast: Array<{
      id: string;
      actor: { namespace: string; id: string; kind: "npc" };
      links: unknown[];
      name: string;
      aliases: string[];
      present: boolean;
      confirmed: boolean;
      publicStance: string;
      provenance: Record<string, unknown>;
    }>;
    objects: unknown[];
    conditions: unknown[];
    threads: Array<{
      id: string;
      title: string;
      summary: string;
      status: string;
      urgency: string;
      entities: string[];
      provenance: Record<string, unknown>;
    }>;
  };
}

export function makeMemoryLumiStateSnapshot(
  timeline: LedgerTimelineV1 | null,
  generatedAt = Date.now(),
): LumiStateSnapshotV1 {
  if (!timeline || !timeline.active) {
    return {
      protocol: LUMI_STATE_PROTOCOL,
      schemaVersion: LUMI_STATE_SCHEMA_VERSION,
      source: {
        extensionId: EXTENSION_ID,
        extensionVersion: EXTENSION_VERSION,
        endpoint: LUMI_MEMORY_STATE_ENDPOINT,
      },
      chatId: timeline?.chatId ?? null,
      revision: timeline?.revision ?? 0,
      freshness: "unavailable",
      generatedAt,
      updatedAt: timeline?.updatedAt ?? null,
      visibility: "public",
      state: { locations: [], times: [], cast: [], objects: [], conditions: [], threads: [] },
    };
  }

  const scene = timeline.reduced.scene;
  const provenance = {
    extensionId: EXTENSION_ID,
    method: "event_sourced_reducer",
    observedAt: scene.updatedAt || timeline.updatedAt,
  };

  const locations = scene.location
    ? [{ id: "scene:location", name: scene.location, current: true, provenance }]
    : [];
  const times = scene.timeCue
    ? [{ id: "scene:time", label: scene.timeCue, current: true, provenance }]
    : [];
  const cast = scene.presentCast.map((name) => {
    const slug = name.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, "_");
    return {
      id: `memory_cast:${slug}`,
      actor: { namespace: "lumi_memory.entity", id: slug, kind: "npc" as const },
      links: [],
      name,
      aliases: [],
      present: true,
      confirmed: true,
      publicStance: "",
      provenance,
    };
  });
  const threads = Object.values(timeline.reduced.threads)
    .filter((t) => t.status === "open")
    .map((t) => ({
      id: t.id,
      title: t.title,
      summary: t.summary,
      status: t.status,
      urgency: t.urgency,
      entities: [...t.entities],
      provenance: {
        extensionId: EXTENSION_ID,
        method: t.manual ? "manual" : "event_sourced_reducer",
        observedAt: t.updatedAt,
      },
    }));

  return {
    protocol: LUMI_STATE_PROTOCOL,
    schemaVersion: LUMI_STATE_SCHEMA_VERSION,
    source: {
      extensionId: EXTENSION_ID,
      extensionVersion: EXTENSION_VERSION,
      endpoint: LUMI_MEMORY_STATE_ENDPOINT,
    },
    chatId: timeline.chatId,
    revision: timeline.revision,
    freshness: timeline.pendingMessageCount > 0 || timeline.paused ? "stale" : "fresh",
    generatedAt,
    updatedAt: timeline.updatedAt,
    visibility: "public",
    state: { locations, times, cast, objects: [], conditions: [], threads },
  };
}

/**
 * Extracts present cast names from an external LumiState / LumiMind RPC snapshot
 * if the user runs those extensions alongside LumiMemory.
 */
export function extractPresentCastFromExternalSnapshot(snapshot: unknown, expectedChatId: string): string[] {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return [];
  const obj = snapshot as Record<string, unknown>;
  if (obj.chatId && obj.chatId !== expectedChatId) return [];
  const state = obj.state && typeof obj.state === "object" ? (obj.state as Record<string, unknown>) : null;
  const cast = Array.isArray(state?.cast) ? state.cast : Array.isArray(obj.actors) ? obj.actors : [];
  const out: string[] = [];
  for (const entry of cast) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    if (rec.present === false) continue;
    const name = typeof rec.name === "string" ? rec.name.trim() : typeof rec.canonicalName === "string" ? rec.canonicalName.trim() : "";
    if (name) out.push(name);
  }
  return out;
}
