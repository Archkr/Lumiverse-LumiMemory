declare const spindle: import("lumiverse-spindle-types").SpindleAPI;

import { DEFAULT_SETTINGS, normalizeSettings, normalizeTimeline } from "./engine";
import type { LedgerTimelineV1, LumiMemorySettings } from "./types";

const SETTINGS_PATH = "global/settings.json";
const MEMORIES_DIR = "memories";

function memoryPath(chatId: string): string {
  return `${MEMORIES_DIR}/${encodeURIComponent(chatId)}.json`;
}

export async function loadSettings(userId: string): Promise<LumiMemorySettings> {
  const stored = await spindle.userStorage.getJson<unknown>(SETTINGS_PATH, { fallback: DEFAULT_SETTINGS, userId });
  return normalizeSettings(stored);
}

export async function saveSettings(userId: string, patch: Partial<LumiMemorySettings>): Promise<LumiMemorySettings> {
  const current = await loadSettings(userId);
  const next = normalizeSettings({ ...current, ...patch });
  await spindle.userStorage.setJson(SETTINGS_PATH, next, { indent: 2, userId });
  return next;
}

export async function loadTimeline(chatId: string, userId: string): Promise<LedgerTimelineV1> {
  const stored = await spindle.userStorage.getJson<unknown>(memoryPath(chatId), { fallback: null, userId });
  return normalizeTimeline(stored, chatId);
}

export async function saveTimeline(timeline: LedgerTimelineV1, userId: string): Promise<void> {
  timeline.updatedAt = Date.now();
  await spindle.userStorage.setJson(memoryPath(timeline.chatId), timeline, { indent: 2, userId });
}

export async function deleteTimeline(chatId: string, userId: string): Promise<void> {
  await spindle.userStorage.delete(memoryPath(chatId), userId).catch(() => undefined);
}
