import type {
  SpindleFrontendContext,
  SpindleMountedComponent,
  SpindleSelectOption,
} from "lumiverse-spindle-types";
import type {
  ArcRecord,
  BackendToFrontend,
  ChapterRecord,
  FrontendState,
  FrontendToBackend,
  LedgerArchiveV1,
  LedgerUpdateMode,
  LumiMemorySettings,
  ManualItemKind,
  PromptCompilationPreview,
} from "./types";
import { formatAnchorQuote } from "./engine";
import { LUMI_MEMORY_GUIDE } from "./ui/guide";
import { LUMI_MEMORY_CSS } from "./ui/styles";

type MainTab = "chronicle" | "ledger" | "preview" | "diagnostics" | "settings";
type LedgerSubTab = "facts" | "threads" | "anchors" | "secrets" | "relations";
type SaveStatus = "saved" | "dirty" | "saving" | "error";

const BRAND_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16"/><path d="M8.5 7.5h7"/><path d="M8.5 11.5h7"/><path d="M8.5 15.5h4.5"/></svg>`;

const ICONS: Record<string, string> = {
  chronicle: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2.5h9a1.5 1.5 0 0 1 1.5 1.5v9.5H4.5A1.5 1.5 0 0 0 3 15V2.5z"/><path d="M6 5.5h4.5M6 8.5h4.5M6 11.2h2.8"/></svg>`,
  ledger: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2"/><path d="M5.5 6h5M5.5 8.8h5M5.5 11.5h3"/></svg>`,
  preview: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M1.6 8s2.3-3.8 6.4-3.8S14.4 8 14.4 8s-2.3 3.8-6.4 3.8S1.6 8 1.6 8z"/><circle cx="8" cy="8" r="1.7"/></svg>`,
  health: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M1.8 8.5h2.7l1.5-4.2 2.4 7.4 1.6-3.2h4.2"/></svg>`,
  settings: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h3M8 4h6M2 12h6M11 12h3"/><circle cx="6.5" cy="4" r="1.5"/><circle cx="9.5" cy="12" r="1.5"/></svg>`,
  sync: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.5 2.5v3h-3"/></svg>`,
  pause: `<svg viewBox="0 0 16 16" fill="currentColor"><rect x="4" y="3" width="2.6" height="10" rx=".8"/><rect x="9.4" y="3" width="2.6" height="10" rx=".8"/></svg>`,
  play: `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.2 2.9v10.2c0 .8.9 1.2 1.5.8l7-5.1a1 1 0 0 0 0-1.6l-7-5.1c-.6-.4-1.5 0-1.5.8z"/></svg>`,
  plus: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>`,
  edit: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.8V14h2.2L13 6.2 9.8 3 2 10.8z"/><path d="M8.8 4l3.2 3.2"/></svg>`,
  pin: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2.5h6M6 2.5v4L4.5 8v1h7V8L10 6.5v-4M8 9v4.5"/></svg>`,
  lock: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="10" height="7" rx="1.4"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>`,
  check: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 8.4l3.1 3.1 6.5-6.8"/></svg>`,
  trash: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h10M6 2.5h4l.5 2H5.5l.5-2zM4.5 4.5l.6 9h5.8l.6-9M6.7 7v4M9.3 7v4"/></svg>`,
  chevron: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 6.5L8 9.5l3-3"/></svg>`,
  search: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="7.2" cy="7.2" r="4.5"/><path d="M10.8 10.8l3 3"/></svg>`,
  shield: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.8l5 2v4.3c0 3-2.1 5.3-5 6.2-2.9-.9-5-3.2-5-6.2V3.8l5-2z"/></svg>`,
  spark: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 1.8c.3 2.5 1.7 3.9 4.2 4.2C9.7 6.3 8.3 7.7 8 10.2 7.7 7.7 6.3 6.3 3.8 6 6.3 5.7 7.7 4.3 8 1.8z"/></svg>`,
  copy: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.4"/><path d="M10.5 5.5V3.9A1.4 1.4 0 0 0 9.1 2.5H3.9A1.4 1.4 0 0 0 2.5 3.9v5.2a1.4 1.4 0 0 0 1.4 1.4h1.6"/></svg>`,
  download: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7.5M5 7.5l3 3 3-3M2.5 12.5h11"/></svg>`,
  upload: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 10V2.5M5 5.5l3-3 3 3M2.5 12.5h11"/></svg>`,
  book: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.2A1.7 1.7 0 0 1 4.2 1.5h9.3v11H4.2a1.7 1.7 0 0 0-1.7 1.7v-11z"/><path d="M2.5 12.5v1.7A1.3 1.3 0 0 0 3.8 15.5h9.7"/></svg>`,
  layers: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2l5.8 3-5.8 3-5.8-3 5.8-3z"/><path d="M2.2 8.2L8 11.2l5.8-3M2.2 11.2L8 14.2l5.8-3"/></svg>`,
  zap: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 1.8L3.4 9h4.2L7 14.2 12.6 7H8.4L9 1.8z"/></svg>`,
  close: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>`,
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name: string, small = false): HTMLSpanElement {
  const span = el("span", small ? "lmem-icon lmem-icon-sm" : "lmem-icon");
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = ICONS[name] ?? "";
  return span;
}

function iconBtn(
  iconName: string,
  label: string,
  onClick: (event: MouseEvent) => void,
  extraClass = "",
): HTMLButtonElement {
  const button = el("button", `lmem-icon-btn ${extraClass}`.trim());
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.append(icon(iconName, extraClass.includes("lmem-icon-btn-xs")));
  button.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick(e);
  });
  return button;
}

function btn(
  label: string,
  onClick: () => void,
  variant: "default" | "primary" | "danger" | "quiet" = "default",
  options?: { small?: boolean; icon?: string; disabled?: boolean },
): HTMLButtonElement {
  const classes = ["lmem-btn"];
  if (variant !== "default") classes.push(`lmem-btn-${variant}`);
  if (options?.small) classes.push("lmem-btn-sm");
  const button = el("button", classes.join(" "));
  button.type = "button";
  if (options?.disabled) button.disabled = true;
  if (options?.icon) button.append(icon(options.icon, true));
  button.append(document.createTextNode(label));
  button.addEventListener("click", onClick);
  return button;
}

function pill(text: string, tone: "default" | "good" | "accent" | "warn" | "danger" = "default"): HTMLSpanElement {
  return el("span", tone === "default" ? "lmem-pill" : `lmem-pill lmem-pill-${tone}`, text);
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function safeActiveChat(ctx: SpindleFrontendContext): { chatId: string | null; characterId: string | null } {
  try {
    return ctx.getActiveChat();
  } catch {
    return { chatId: null, characterId: null };
  }
}

function pct(ratio: number): string {
  return `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
}

function createReqId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function splitCsv(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function setup(ctx: SpindleFrontendContext): () => void {
  ctx.deferReady();
  const cleanups: Array<() => void> = [];
  cleanups.push(ctx.dom.addStyle(LUMI_MEMORY_CSS));

  const connectionsApi = (
    ctx as SpindleFrontendContext & {
      connections?: { getActive(): { activeProfileId: string | null }; subscribe(fn: () => void): () => void };
    }
  ).connections;

  const drawer = ctx.ui.registerDrawerTab({
    id: "lumi-memory",
    title: "LumiMemory — Chronicle & Memory",
    shortName: "Memory",
    headerTitle: "LumiMemory",
    description: "Cache-native, event-sourced long-term memory, delta chapters, verbatim anchors, and epistemic secrets",
    keywords: ["memory", "ledger", "chronicle", "chapters", "arcs", "volumes", "secrets", "anchors", "cache"],
    guide: LUMI_MEMORY_GUIDE,
    iconSvg: BRAND_ICON,
  });
  cleanups.push(() => drawer.destroy());

  const root = el("div", "lmem-root lmem-drawer");
  drawer.root.appendChild(root);
  cleanups.push(() => root.remove());

  let state: FrontendState | null = null;
  let activeTab: MainTab = "chronicle";
  let ledgerSubTab: LedgerSubTab = "facts";
  let searchFilter = "";
  let showResolved = false;
  let notice: { tone: "info" | "success" | "warning" | "error"; message: string } | null = null;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  let previewData: PromptCompilationPreview | null = null;
  let settingsDraft: LumiMemorySettings | null = null;
  let saveStatus: SaveStatus = "saved";
  let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
  let testResult: { ok: boolean; message: string } | null = null;
  let decisionTestResult: { ok: boolean; message: string } | null = null;
  let ledgerListHost: HTMLElement | null = null;
  let advancedOpen = false;
  let sceneOpen = false;
  const openChronicleIds = new Set<string>();

  const mountedComponents = new Set<SpindleMountedComponent<unknown>>();
  let pendingMounts: Array<() => void> = [];

  const pendingRequests = new Map<
    string,
    { resolve: (msg: BackendToFrontend) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();
  const openModals = new Set<ReturnType<typeof ctx.ui.showModal>>();

  function destroyMountedComponents(): void {
    for (const handle of mountedComponents) {
      try {
        handle.destroy();
      } catch {
        // Ignore teardown errors on detached containers.
      }
    }
    mountedComponents.clear();
    pendingMounts = [];
  }

  function queueMount<T>(factory: () => SpindleMountedComponent<T>, fallback: () => void): void {
    pendingMounts.push(() => {
      try {
        const handle = factory();
        mountedComponents.add(handle as SpindleMountedComponent<unknown>);
      } catch {
        fallback();
      }
    });
  }

  function flushMounts(): void {
    const queue = pendingMounts;
    pendingMounts = [];
    for (const fn of queue) fn();
  }

  function activeConnectionId(): string | null {
    try {
      return connectionsApi?.getActive().activeProfileId ?? null;
    } catch {
      return null;
    }
  }

  function send(msg: FrontendToBackend): void {
    ctx.sendToBackend(msg);
  }

  function request<T extends BackendToFrontend>(msg: FrontendToBackend & { requestId: string }, timeoutMs = 45_000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingRequests.delete(msg.requestId);
        reject(new Error("Request timed out."));
      }, timeoutMs);
      pendingRequests.set(msg.requestId, {
        resolve: (res) => resolve(res as T),
        reject,
        timer,
      });
      send(msg);
    });
  }

  function showNotice(tone: "info" | "success" | "warning" | "error", message: string): void {
    notice = { tone, message };
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      notice = null;
      render();
    }, 5500);
    render();
  }

  function updateBadge(): void {
    const tl = state?.timeline;
    if (!tl || !tl.active) {
      drawer.setBadge(null);
      return;
    }
    if (tl.health === "error") drawer.setBadge("!");
    else if (state?.busy.working) drawer.setBadge("•••");
    else if (tl.paused) drawer.setBadge("Ⅱ");
    else if (tl.pendingMessageCount > 0) drawer.setBadge(String(tl.pendingMessageCount));
    else drawer.setBadge(null);
  }

  function syncContext(): void {
    const active = safeActiveChat(ctx);
    send({
      type: "refresh",
      chatId: active.chatId,
      characterId: active.characterId,
      activeConnectionId: activeConnectionId(),
    });
  }

  async function persistDraftSettings(showToast = false): Promise<void> {
    if (!settingsDraft) return;
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
    saveStatus = "saving";
    updateSavePill();
    try {
      const res = await request<Extract<BackendToFrontend, { type: "settings_saved" }>>({
        type: "save_settings",
        requestId: createReqId(),
        chatId: state?.activeChatId ?? null,
        patch: { ...settingsDraft },
      });
      settingsDraft = { ...res.settings };
      saveStatus = "saved";
      updateSavePill();
      if (showToast) showNotice("success", "LumiMemory settings saved.");
    } catch (err) {
      saveStatus = "error";
      updateSavePill();
      showNotice("error", err instanceof Error ? err.message : String(err));
    }
  }

  let saveStatusNode: HTMLElement | null = null;
  function updateSavePill(): void {
    if (!saveStatusNode) return;
    if (saveStatus === "saving") {
      saveStatusNode.className = "lmem-pill lmem-pill-accent";
      saveStatusNode.textContent = "Saving…";
    } else if (saveStatus === "dirty") {
      saveStatusNode.className = "lmem-pill lmem-pill-warn";
      saveStatusNode.textContent = "Unsaved changes";
    } else if (saveStatus === "error") {
      saveStatusNode.className = "lmem-pill lmem-pill-danger";
      saveStatusNode.textContent = "Save failed";
    } else {
      saveStatusNode.className = "lmem-pill lmem-pill-good";
      saveStatusNode.textContent = "All changes saved";
    }
  }

  function scheduleAutoSave(): void {
    saveStatus = "dirty";
    updateSavePill();
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      autoSaveTimer = null;
      void persistDraftSettings(false);
    }, 500);
  }

  function openModal(title: string, build: (body: HTMLElement, close: () => void) => void): void {
    const content = el("div", "lmem-root lmem-form");
    content.style.padding = "4px 2px";
    const modal = ctx.ui.showModal({ title, width: 490, maxHeight: 600 });
    modal.root.appendChild(content);
    openModals.add(modal);
    const close = () => {
      openModals.delete(modal);
      modal.dismiss();
    };
    build(content, close);
  }

  function renderSwitchControl(
    label: string,
    desc: string,
    checked: boolean,
    onChange: (val: boolean) => void,
  ): HTMLElement {
    const row = el("div", "lmem-switch-row");
    const copy = el("div", "lmem-switch-copy");
    copy.append(el("strong", undefined, label), el("span", undefined, desc));
    const slot = el("div");

    const fallback = () => {
      slot.innerHTML = "";
      const wrap = el("label", "lmem-fallback-toggle");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = checked;
      cb.setAttribute("aria-label", label);
      cb.addEventListener("change", () => onChange(cb.checked));
      wrap.append(cb, el("span", "lmem-fallback-track"));
      slot.append(wrap);
    };

    if (typeof ctx.components?.mountSwitch === "function") {
      queueMount(
        () => ctx.components.mountSwitch(slot, { checked, size: "md", ariaLabel: label, onChange }),
        fallback,
      );
    } else {
      fallback();
    }
    row.append(copy, slot);
    return row;
  }

  function renderNumberField(
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    integer: boolean,
    onChange: (val: number) => void,
    hint?: string,
  ): HTMLElement {
    const field = el("div", "lmem-field");
    field.append(el("label", "lmem-label", label));
    const slot = el("div", "lmem-control-slot");
    const fallback = () => {
      slot.innerHTML = "";
      const inp = el("input", "lmem-input");
      inp.type = "number";
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = String(value);
      inp.addEventListener("input", () => {
        const parsed = Number(inp.value);
        if (Number.isFinite(parsed)) onChange(parsed);
      });
      slot.append(inp);
    };
    if (typeof ctx.components?.mountNumberStepper === "function") {
      queueMount(
        () =>
          ctx.components.mountNumberStepper(slot, {
            value,
            min,
            max,
            step,
            integer,
            onChange: (next) => {
              if (next !== null && Number.isFinite(next)) onChange(next);
            },
          }),
        fallback,
      );
    } else {
      fallback();
    }
    field.append(slot);
    if (hint) field.append(el("div", "lmem-hint", hint));
    return field;
  }

  function openSceneModal(): void {
    const tl = state?.timeline;
    if (!tl) return;
    const sc = tl.reduced.scene;
    openModal("Edit Active Scene", (body, close) => {
      const locIn = el("input", "lmem-input");
      locIn.value = sc.location;
      const timeIn = el("input", "lmem-input");
      timeIn.value = sc.timeCue;
      const castIn = el("input", "lmem-input");
      castIn.value = sc.presentCast.join(", ");
      const moodIn = el("input", "lmem-input");
      moodIn.value = sc.mood;

      const wrap = (label: string, control: HTMLElement, hint?: string) => {
        const f = el("div", "lmem-field");
        f.append(el("label", "lmem-label", label), control);
        if (hint) f.append(el("div", "lmem-hint", hint));
        return f;
      };
      body.append(
        wrap("Location", locIn),
        wrap("Time / Date Cue", timeIn),
        wrap("Present Cast (comma-separated)", castIn, "Drives epistemic secret isolation and 1-hop entity recall."),
        wrap("Atmosphere / Mood", moodIn),
      );
      const row = el("div", "lmem-toolbar");
      row.style.justifyContent = "flex-end";
      row.append(
        btn("Cancel", close, "quiet"),
        btn(
          "Save Scene",
          () => {
            send({
              type: "update_scene",
              chatId: tl.chatId,
              location: locIn.value,
              timeCue: timeIn.value,
              presentCast: splitCsv(castIn.value),
              mood: moodIn.value,
            });
            close();
          },
          "primary",
          { icon: "check" },
        ),
      );
      body.append(row);
    });
  }

  function openItemModal(kind: ManualItemKind, existing?: Record<string, unknown>, itemId?: string): void {
    const tl = state?.timeline;
    if (!tl) return;
    const title = `${itemId ? "Edit" : "Add"} ${kind[0].toUpperCase()}${kind.slice(1)}`;
    openModal(title, (body, close) => {
      const wrap = (label: string, control: HTMLElement, hint?: string) => {
        const f = el("div", "lmem-field");
        f.append(el("label", "lmem-label", label), control);
        if (hint) f.append(el("div", "lmem-hint", hint));
        return f;
      };
      const fields: Record<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement> = {};

      if (kind === "fact") {
        const textIn = el("textarea", "lmem-textarea");
        textIn.rows = 3;
        textIn.value = String(existing?.text ?? "");
        const catSel = el("select", "lmem-select");
        for (const c of ["world", "character", "event", "object", "location", "rule"]) {
          const opt = el("option", undefined, c);
          opt.value = c;
          if (existing?.category === c) opt.selected = true;
          catSel.append(opt);
        }
        const entIn = el("input", "lmem-input");
        entIn.value = Array.isArray(existing?.entities) ? (existing.entities as string[]).join(", ") : "";
        fields.text = textIn;
        fields.category = catSel;
        fields.entities = entIn;
        body.append(wrap("Fact Text", textIn), wrap("Category", catSel), wrap("Entities (comma-separated)", entIn));
      } else if (kind === "thread") {
        const titleIn = el("input", "lmem-input");
        titleIn.value = String(existing?.title ?? "");
        const sumIn = el("textarea", "lmem-textarea");
        sumIn.rows = 3;
        sumIn.value = String(existing?.summary ?? "");
        const urgSel = el("select", "lmem-select");
        for (const u of ["high", "medium", "low"]) {
          const opt = el("option", undefined, u);
          opt.value = u;
          if ((existing?.urgency ?? "medium") === u) opt.selected = true;
          urgSel.append(opt);
        }
        const entIn = el("input", "lmem-input");
        entIn.value = Array.isArray(existing?.entities) ? (existing.entities as string[]).join(", ") : "";
        fields.title = titleIn;
        fields.summary = sumIn;
        fields.urgency = urgSel;
        fields.entities = entIn;
        body.append(wrap("Thread Title", titleIn), wrap("Summary", sumIn), wrap("Urgency", urgSel), wrap("Entities", entIn));
      } else if (kind === "secret") {
        const sumIn = el("textarea", "lmem-textarea");
        sumIn.rows = 3;
        sumIn.value = String(existing?.summary ?? "");
        const knownIn = el("input", "lmem-input");
        knownIn.value = Array.isArray(existing?.knownBy) ? (existing.knownBy as string[]).join(", ") : "";
        const hiddenIn = el("input", "lmem-input");
        hiddenIn.value = Array.isArray(existing?.concealedFrom) ? (existing.concealedFrom as string[]).join(", ") : "";
        const fbIn = el("textarea", "lmem-textarea");
        fbIn.rows = 2;
        fbIn.placeholder = "Actor: What they falsely believe (one per line)";
        if (Array.isArray(existing?.falseBeliefs)) {
          fbIn.value = (existing.falseBeliefs as Array<{ actor: string; belief: string }>)
            .map((fb) => `${fb.actor}: ${fb.belief}`)
            .join("\n");
        }
        fields.summary = sumIn;
        fields.knownBy = knownIn;
        fields.concealedFrom = hiddenIn;
        fields.falseBeliefs = fbIn;
        body.append(
          wrap("Secret Summary", sumIn),
          wrap("Known By (comma-separated)", knownIn, "In strict epistemic mode, only injected when a knower is present."),
          wrap("Concealed From (comma-separated)", hiddenIn),
          wrap("False Beliefs (Actor: Belief per line)", fbIn),
        );
      } else if (kind === "relation") {
        const fromIn = el("input", "lmem-input");
        fromIn.value = String(existing?.from ?? "");
        const toIn = el("input", "lmem-input");
        toIn.value = String(existing?.to ?? "");
        const stanceIn = el("input", "lmem-input");
        stanceIn.value = String(existing?.stance ?? "");
        const sumIn = el("textarea", "lmem-textarea");
        sumIn.rows = 2;
        sumIn.value = String(existing?.summary ?? "");
        fields.from = fromIn;
        fields.to = toIn;
        fields.stance = stanceIn;
        fields.summary = sumIn;
        body.append(wrap("From", fromIn), wrap("To", toIn), wrap("Stance (e.g. wary ally, estranged)", stanceIn), wrap("Summary", sumIn));
      } else {
        const kindSel = el("select", "lmem-select");
        for (const k of ["vow", "nickname", "injury", "item", "hook", "quote"]) {
          const opt = el("option", undefined, k);
          opt.value = k;
          if ((existing?.kind ?? "vow") === k) opt.selected = true;
          kindSel.append(opt);
        }
        const quoteIn = el("textarea", "lmem-textarea");
        quoteIn.rows = 3;
        quoteIn.value = String(existing?.quote ?? "");
        const noteIn = el("input", "lmem-input");
        noteIn.value = String(existing?.note ?? "");
        const entIn = el("input", "lmem-input");
        entIn.value = Array.isArray(existing?.entities) ? (existing.entities as string[]).join(", ") : "";
        fields.kind = kindSel;
        fields.quote = quoteIn;
        fields.note = noteIn;
        fields.entities = entIn;
        body.append(
          wrap("Anchor Type", kindSel),
          wrap("Exact Verbatim Detail / Quote", quoteIn, "Preserved verbatim across Chapter → Arc → Volume rollups."),
          wrap("Context Note", noteIn),
          wrap("Entities (comma-separated)", entIn),
        );
      }

      const row = el("div", "lmem-toolbar");
      row.style.justifyContent = "flex-end";
      row.append(
        btn("Cancel", close, "quiet"),
        btn(
          "Save",
          () => {
            const data: Record<string, unknown> = { locked: true };
            if (kind === "fact") {
              data.text = fields.text.value.trim();
              data.category = fields.category.value;
              data.entities = splitCsv(fields.entities.value);
            } else if (kind === "thread") {
              data.title = fields.title.value.trim();
              data.summary = fields.summary.value.trim();
              data.urgency = fields.urgency.value;
              data.entities = splitCsv(fields.entities.value);
            } else if (kind === "secret") {
              data.summary = fields.summary.value.trim();
              data.knownBy = splitCsv(fields.knownBy.value);
              data.concealedFrom = splitCsv(fields.concealedFrom.value);
              data.falseBeliefs = fields.falseBeliefs.value
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean)
                .map((line) => {
                  const idx = line.indexOf(":");
                  if (idx < 1) return null;
                  return { actor: line.slice(0, idx).trim(), belief: line.slice(idx + 1).trim() };
                })
                .filter(Boolean);
            } else if (kind === "relation") {
              data.from = fields.from.value.trim();
              data.to = fields.to.value.trim();
              data.stance = fields.stance.value.trim();
              data.summary = fields.summary.value.trim();
            } else {
              data.kind = fields.kind.value;
              data.quote = fields.quote.value.trim();
              data.note = fields.note.value.trim();
              data.entities = splitCsv(fields.entities.value);
            }
            send({ type: "upsert_item", chatId: tl.chatId, itemKind: kind, itemId, data });
            close();
          },
          "primary",
          { icon: "check" },
        ),
      );
      body.append(row);
    });
  }

  function openChapterModal(chapter: ChapterRecord): void {
    const tl = state?.timeline;
    if (!tl) return;
    openModal(`Edit Chapter ${chapter.number}`, (body, close) => {
      const titleIn = el("input", "lmem-input");
      titleIn.value = chapter.title;
      const sumIn = el("textarea", "lmem-textarea");
      sumIn.rows = 6;
      sumIn.value = chapter.deltaSummary;
      let locked = chapter.locked;

      const f1 = el("div", "lmem-field");
      f1.append(el("label", "lmem-label", "Title"), titleIn);
      const f2 = el("div", "lmem-field");
      f2.append(el("label", "lmem-label", "Delta Summary"), sumIn);

      const lockWrap = el("label", "lmem-switch-row");
      const copy = el("div", "lmem-switch-copy");
      copy.append(el("strong", undefined, "Lock Chapter"), el("span", undefined, "Protects this chapter from automatic pruning or rebuilds."));
      const toggle = el("span", "lmem-fallback-toggle");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = locked;
      cb.addEventListener("change", () => (locked = cb.checked));
      toggle.append(cb, el("span", "lmem-fallback-track"));
      lockWrap.append(copy, toggle);

      body.append(f1, f2, lockWrap);
      const row = el("div", "lmem-toolbar");
      row.style.justifyContent = "flex-end";
      row.append(
        btn("Cancel", close, "quiet"),
        btn(
          "Save Chapter",
          () => {
            send({
              type: "edit_chapter",
              chatId: tl.chatId,
              chapterId: chapter.id,
              title: titleIn.value,
              deltaSummary: sumIn.value,
              locked,
            });
            close();
          },
          "primary",
          { icon: "check" },
        ),
      );
      body.append(row);
    });
  }

  function openArcModal(arc: ArcRecord): void {
    const tl = state?.timeline;
    if (!tl) return;
    openModal(`Edit Arc ${arc.number}`, (body, close) => {
      const titleIn = el("input", "lmem-input");
      titleIn.value = arc.title;
      const sumIn = el("textarea", "lmem-textarea");
      sumIn.rows = 7;
      sumIn.value = arc.summary;
      let locked = arc.locked;

      const f1 = el("div", "lmem-field");
      f1.append(el("label", "lmem-label", "Title"), titleIn);
      const f2 = el("div", "lmem-field");
      f2.append(el("label", "lmem-label", "Arc Summary"), sumIn);

      const lockWrap = el("label", "lmem-switch-row");
      const copy = el("div", "lmem-switch-copy");
      copy.append(el("strong", undefined, "Lock Arc"), el("span", undefined, "Keep this arc fixed across rebuilds."));
      const toggle = el("span", "lmem-fallback-toggle");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = locked;
      cb.addEventListener("change", () => (locked = cb.checked));
      toggle.append(cb, el("span", "lmem-fallback-track"));
      lockWrap.append(copy, toggle);

      body.append(f1, f2, lockWrap);
      const row = el("div", "lmem-toolbar");
      row.style.justifyContent = "flex-end";
      row.append(
        btn("Cancel", close, "quiet"),
        btn(
          "Save Arc",
          () => {
            send({
              type: "edit_arc",
              chatId: tl.chatId,
              arcId: arc.id,
              title: titleIn.value,
              summary: sumIn.value,
              locked,
            });
            close();
          },
          "primary",
          { icon: "check" },
        ),
      );
      body.append(row);
    });
  }

  function renderHeader(): HTMLElement {
    const header = el("header", "lmem-header");
    const mark = el("div", "lmem-mark");
    mark.innerHTML = BRAND_ICON;

    const copy = el("div", "lmem-brand-copy");
    const row = el("div", "lmem-title-row");
    row.append(el("span", "lmem-eyebrow", "LumiMemory"));
    const tl = state?.timeline;
    if (state?.busy.working) row.append(pill("Working", "accent"));
    else if (tl?.health === "ready") row.append(pill("Ready", "good"));
    else if (tl?.health === "paused") row.append(pill("Paused", "warn"));
    else if (tl?.health === "waiting") row.append(pill(`${tl.pendingMessageCount} Pending`, "warn"));
    else if (tl?.health === "error") row.append(pill("Error", "danger"));
    else row.append(pill("Inactive"));

    copy.append(
      row,
      el(
        "div",
        "lmem-subtitle",
        tl?.active
          ? `Rev ${tl.revision} · ${tl.updateMode} · ${(tl.volumes ?? []).length}V ${tl.arcs.length}A ${tl.chapters.length}C`
          : "Cache-native event-sourced memory",
      ),
    );

    const actions = el("div", "lmem-tool-group");
    if (tl?.active) {
      actions.append(
        iconBtn(
          tl.paused ? "play" : "pause",
          tl.paused ? "Resume LumiMemory" : "Pause LumiMemory",
          () => send({ type: "pause", chatId: tl.chatId, paused: !tl.paused }),
          tl.paused ? "active" : "",
        ),
        iconBtn("sync", "Sync & reconcile now", () => send({ type: "sync_now", chatId: tl.chatId }), "primary"),
      );
    } else {
      actions.append(iconBtn("sync", "Refresh state", syncContext));
    }

    header.append(mark, copy, actions);
    return header;
  }

  function renderActivationHero(): HTMLElement {
    const hero = el("section", "lmem-hero");
    const visual = el("div", "lmem-hero-visual");
    const emblem = el("div", "lmem-hero-emblem");
    emblem.innerHTML = BRAND_ICON;
    visual.append(el("span", "lmem-hero-ring"), el("span", "lmem-hero-ring inner"), emblem);

    hero.append(
      visual,
      el("h2", undefined, "Activate LumiMemory"),
      el(
        "p",
        undefined,
        "Non-destructive, cache-native memory: splice immutable Chapters, Arcs & Volumes in the prefix while injecting scene-scoped facts, verbatim anchors, and epistemic secrets at the late tail.",
      ),
    );

    const chips = el("div", "lmem-chip-row");
    for (const label of ["Two-Zone KV Cache", "Event-Sourced", "Verbatim Anchors", "Epistemic Secrets", "Swipe & Fork Safe"]) {
      chips.append(pill(label, "accent"));
    }
    hero.append(chips);

    const perms = state?.permissions;
    const missing: string[] = [];
    if (perms && !perms.interceptor) missing.push("interceptor");
    if (perms && !perms.generation) missing.push("generation");
    if (perms && !perms.chatMutation) missing.push("chat_mutation");
    if (missing.length > 0) {
      const warn = el("div", "lmem-chip-row");
      for (const m of missing) warn.append(pill(`Missing: ${m}`, "danger"));
      hero.append(warn);
    }

    const ctaRow = el("div", "lmem-toolbar");
    if (state?.activeChatId) {
      ctaRow.append(
        btn(
          "Activate on This Chat",
          () => {
            if (state?.activeChatId) send({ type: "activate", chatId: state.activeChatId });
          },
          "primary",
          { icon: "spark" },
        ),
      );
    } else {
      hero.append(el("div", "lmem-hint", "Open any chat to activate LumiMemory."));
    }
    ctaRow.append(btn("Configure Sidecar", () => { activeTab = "settings"; render(); }, "quiet", { icon: "settings" }));
    hero.append(ctaRow);
    return hero;
  }

  function renderChronicleView(): HTMLElement {
    const view = el("div", "lmem-view");
    const tl = state?.timeline;
    if (!tl) return view;

    const s = state?.settings;
    const lastTurn = tl.cache.lastTurn;
    const triggerAt = s ? s.verbatimTailMessages + s.maxChapterMessages : 24;
    const progressRatio = triggerAt > 0 ? Math.min(1, tl.pendingMessageCount / triggerAt) : 0;

    // Compact Window & Progress Strip
    const strip = el("div", "lmem-strip");
    const stripTop = el("div", "lmem-strip-row");
    const leftMeta = el("div", "lmem-item-meta");
    leftMeta.append(el("strong", "lmem-strip-count", `${tl.pendingMessageCount} / ${triggerAt} unsummarized`));
    if (tl.cache.totalTurns > 1) {
      leftMeta.append(pill(`${pct(tl.cache.hitRate)} cache`, tl.cache.hitRate >= 0.7 ? "good" : "default"));
    }
    if (lastTurn && lastTurn.compressionRatio > 0) {
      leftMeta.append(pill(`${pct(lastTurn.compressionRatio)} saved`, "accent"));
    }
    stripTop.append(leftMeta);

    if (s) {
      const batchTxt =
        s.sealOnSceneShifts && s.minChapterMessages !== s.maxChapterMessages
          ? `${s.minChapterMessages}–${s.maxChapterMessages}`
          : `${s.maxChapterMessages}`;
      const modeName =
        tl.updateMode === "windowed"
          ? "Window"
          : tl.updateMode === "lagged"
            ? `Delay ${Math.max(1, tl.updateLagTurns || 2)}`
            : tl.updateMode === "manual"
              ? "Manual"
              : "Every Reply";
      const schedChip = el("button", "lmem-link-btn", `${modeName} · ${triggerAt}/${batchTxt}`);
      schedChip.type = "button";
      schedChip.title = "Change schedule & chapter window in Settings";
      schedChip.addEventListener("click", () => {
        activeTab = "settings";
        render();
      });
      stripTop.append(schedChip);
    }

    const meter = el("div", "lmem-meter");
    const fill = el("div", `lmem-meter-fill ${progressRatio >= 1 ? "good" : ""}`.trim());
    fill.style.width = pct(progressRatio);
    meter.append(fill);
    strip.append(stripTop, meter);
    view.append(strip);

    // Story Chronicle (Zone A) — primary focus of this tab
    const chronCard = el("div", "lmem-card");
    const chronHead = el("div", "lmem-card-head");
    const chronTitle = el("span", "lmem-section-title");
    chronTitle.append(icon("layers", true), document.createTextNode("Story Chronicle"));
    const chronBtns = el("div", "lmem-toolbar");
    chronBtns.append(
      btn("Seal Chapter", () => send({ type: "seal_chapter_now", chatId: tl.chatId }), "default", { small: true, icon: "book" }),
      btn("Roll Up Arc", () => send({ type: "consolidate_arc_now", chatId: tl.chatId }), "default", { small: true, icon: "layers" }),
    );
    chronHead.append(chronTitle, chronBtns);
    chronCard.append(chronHead);

    const volumes = [...(tl.volumes ?? [])].sort((a, b) => a.number - b.number);
    const arcs = tl.arcs.filter((a) => !a.consolidatedIntoVolumeId).sort((a, b) => a.number - b.number);
    const chapters = tl.chapters.filter((c) => !c.consolidatedIntoArcId).sort((a, b) => a.number - b.number);

    if (volumes.length === 0 && arcs.length === 0 && chapters.length === 0) {
      chronCard.append(el("div", "lmem-empty", "No sealed chapters yet. Chapters seal automatically once your window fills, or click Seal Chapter anytime."));
    } else {
      const spine = el("div", "lmem-timeline");

      const makeChronDetails = (opts: {
        id: string;
        tier: "volume" | "arc" | "chapter";
        badge: string;
        title: string;
        summary: string;
        rawTokens: number;
        compressedTokens: number;
        metaTags: string[];
        locked: boolean;
        onEdit?: () => void;
        onDelete?: () => void;
      }) => {
        const det = el("details", `lmem-chron-entry tier-${opts.tier}`);
        if (openChronicleIds.has(opts.id)) det.open = true;
        det.addEventListener("toggle", () => {
          if (det.open) openChronicleIds.add(opts.id);
          else openChronicleIds.delete(opts.id);
        });

        const sum = el("summary", "lmem-chron-summary");
        const left = el("div", "lmem-item-main");
        const topRow = el("div", "lmem-item-meta");
        topRow.append(
          el("span", `lmem-mini-badge ${opts.tier === "volume" ? "warn" : opts.tier === "arc" ? "accent" : "good"}`, opts.badge),
          el("strong", "lmem-item-title", opts.title),
        );
        const savedRatio = opts.rawTokens > 0 ? Math.max(0, 1 - opts.compressedTokens / opts.rawTokens) : 0;
        const subRow = el("div", "lmem-item-meta");
        subRow.append(
          el("span", undefined, `${opts.rawTokens}t → ${opts.compressedTokens}t (${pct(savedRatio)} saved)`),
          ...opts.metaTags.map((t) => el("span", "lmem-mini-badge", t)),
        );
        if (opts.locked) subRow.append(el("span", "lmem-mini-badge warn", "locked"));
        left.append(topRow, subRow);

        const right = el("div", "lmem-toolbar");
        if (opts.onEdit) right.append(iconBtn("edit", "Edit entry", opts.onEdit, "lmem-icon-btn-xs"));
        if (opts.onDelete) right.append(iconBtn("trash", opts.tier === "arc" ? "Unpack arc" : "Delete chapter", opts.onDelete, "lmem-icon-btn-xs danger"));
        const chev = icon("chevron", true);
        chev.classList.add("lmem-chron-chevron");
        right.append(chev);
        sum.append(left, right);

        const body = el("div", "lmem-chron-body");
        body.append(el("div", "lmem-chron-text", opts.summary));
        det.append(sum, body);
        return det;
      };

      for (const vol of volumes) {
        spine.append(
          makeChronDetails({
            id: vol.id,
            tier: "volume",
            badge: `Vol ${vol.number}`,
            title: vol.title,
            summary: vol.summary,
            rawTokens: vol.rawTokens,
            compressedTokens: vol.compressedTokens,
            metaTags: [`${vol.arcIds.length} arcs`, ...(vol.preservedAnchorIds.length > 0 ? [`${vol.preservedAnchorIds.length} anchors`] : [])],
            locked: vol.locked,
          }),
        );
      }
      for (const arc of arcs) {
        spine.append(
          makeChronDetails({
            id: arc.id,
            tier: "arc",
            badge: `Arc ${arc.number}`,
            title: arc.title,
            summary: arc.summary,
            rawTokens: arc.rawTokens,
            compressedTokens: arc.compressedTokens,
            metaTags: [`${arc.chapterIds.length} ch`, ...(arc.preservedAnchorIds.length > 0 ? [`${arc.preservedAnchorIds.length} anchors`] : [])],
            locked: arc.locked,
            onEdit: () => openArcModal(arc),
            onDelete: () => send({ type: "delete_arc", chatId: tl.chatId, arcId: arc.id }),
          }),
        );
      }
      for (const ch of chapters) {
        spine.append(
          makeChronDetails({
            id: ch.id,
            tier: "chapter",
            badge: `Ch ${ch.number}`,
            title: ch.title,
            summary: ch.deltaSummary,
            rawTokens: ch.rawTokens,
            compressedTokens: ch.compressedTokens,
            metaTags: [`#${ch.startMessageIndex}–#${ch.endMessageIndex}`, ch.sealReason === "scene_shift" ? "scene break" : ch.sealReason],
            locked: ch.locked,
            onEdit: () => openChapterModal(ch),
            onDelete: () => send({ type: "delete_chapter", chatId: tl.chatId, chapterId: ch.id }),
          }),
        );
      }
      chronCard.append(spine);
    }
    view.append(chronCard);

    // Compact collapsible Active Scene footer (collapsed by default)
    const sc = tl.reduced.scene;
    const sceneDet = el("details", "lmem-accordion");
    sceneDet.open = sceneOpen;
    sceneDet.addEventListener("toggle", () => {
      sceneOpen = sceneDet.open;
    });
    const sceneSummary = el("summary", "lmem-accordion-head");
    const sceneLeft = el("div", "lmem-scene-summary-left");
    const sceneTitle = el("span", "lmem-section-title");
    sceneTitle.append(icon("spark", true), document.createTextNode("Active Scene"));
    const previewParts: string[] = [];
    if (sc.location) previewParts.push(sc.location);
    if (sc.presentCast.length > 0) previewParts.push(`${sc.presentCast.length} present`);
    sceneLeft.append(sceneTitle, el("span", "lmem-scene-preview", previewParts.join(" · ") || "Auto-detected"));

    const sceneRight = el("div", "lmem-toolbar");
    const editSceneBtn = iconBtn("edit", "Edit active scene", openSceneModal, "lmem-icon-btn-xs");
    editSceneBtn.addEventListener("click", (ev) => ev.stopPropagation());
    const sceneChev = icon("chevron", true);
    sceneChev.classList.add("lmem-chron-chevron");
    sceneRight.append(editSceneBtn, sceneChev);
    sceneSummary.append(sceneLeft, sceneRight);

    const sceneBody = el("div", "lmem-accordion-body");
    if (sc.location || sc.timeCue || sc.presentCast.length > 0 || sc.mood) {
      const meta = el("div", "lmem-scene-meta");
      if (sc.location) meta.append(el("span", "lmem-scene-pill", sc.location));
      if (sc.timeCue) meta.append(el("span", "lmem-scene-pill", sc.timeCue));
      if (sc.mood) meta.append(el("span", "lmem-scene-pill lmem-pill-accent", sc.mood));
      if (meta.childElementCount > 0) sceneBody.append(meta);
      if (sc.presentCast.length > 0) {
        const rail = el("div", "lmem-cast-rail");
        for (const actor of sc.presentCast) {
          const chip = el("span", "lmem-cast-chip");
          chip.append(el("span", "lmem-cast-avatar", initials(actor)), document.createTextNode(actor));
          rail.append(chip);
        }
        sceneBody.append(rail);
      }
    } else {
      sceneBody.append(el("div", "lmem-hint", "Location, time cue, and present cast populate automatically after analysis, or click edit to set manually."));
    }
    sceneDet.append(sceneSummary, sceneBody);
    view.append(sceneDet);

    return view;
  }

  function renderLedgerItemsInto(container: HTMLElement): void {
    container.innerHTML = "";
    const tl = state?.timeline;
    if (!tl) return;
    const r = tl.reduced;
    const q = searchFilter.trim().toLocaleLowerCase();

    if (ledgerSubTab === "facts") {
      const items = Object.values(r.facts)
        .filter((f) => (showResolved || f.status === "active") && (!q || f.text.toLocaleLowerCase().includes(q) || f.entities.some((e) => e.toLocaleLowerCase().includes(q))))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) {
        container.append(el("div", "lmem-empty", "No matching facts. Facts are extracted automatically with contradiction/supersede tracking, or click Add."));
        return;
      }
      for (const f of items) {
        const box = el("div", `lmem-item ${f.pinned ? "pinned" : ""} ${f.locked ? "locked" : ""}`.trim());
        const main = el("div", "lmem-item-main");
        const meta = el("div", "lmem-item-meta");
        meta.append(el("span", "lmem-mini-badge accent", f.category));
        if (f.status !== "active") meta.append(el("span", "lmem-mini-badge warn", f.status));
        if (f.pinned) meta.append(el("span", "lmem-mini-badge good", "pinned"));
        if (f.locked) meta.append(el("span", "lmem-mini-badge", "locked"));
        if (f.evidence) meta.append(el("span", undefined, `msg #${f.evidence.messageIndex}`));
        main.append(meta, el("div", "lmem-item-body", f.text));
        if (f.entities.length > 0) main.append(el("div", "lmem-hint", f.entities.join(" · ")));
        if (f.evidence?.excerpt) {
          const prov = el("details", "lmem-provenance");
          prov.append(el("summary", undefined, "Source excerpt"), el("blockquote", undefined, f.evidence.excerpt));
          main.append(prov);
        }

        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn("pin", f.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "fact", itemId: f.id, field: "pinned" }), `lmem-icon-btn-xs ${f.pinned ? "active" : ""}`),
          iconBtn("edit", "Edit fact", () => openItemModal("fact", f as unknown as Record<string, unknown>, f.id), "lmem-icon-btn-xs"),
          iconBtn("trash", "Delete fact", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "fact", itemId: f.id }), "lmem-icon-btn-xs danger"),
        );
        box.append(main, rail);
        container.append(box);
      }
    } else if (ledgerSubTab === "threads") {
      const items = Object.values(r.threads)
        .filter((t) => (showResolved || t.status === "open") && (!q || t.title.toLocaleLowerCase().includes(q) || t.summary.toLocaleLowerCase().includes(q)))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) {
        container.append(el("div", "lmem-empty", "No matching threads. Open story hooks & promises stay protected across hundreds of turns."));
        return;
      }
      for (const t of items) {
        const box = el("div", `lmem-item ${t.pinned ? "pinned" : ""} ${t.locked ? "locked" : ""}`.trim());
        const main = el("div", "lmem-item-main");
        const meta = el("div", "lmem-item-meta");
        meta.append(el("span", `lmem-mini-badge ${t.urgency === "high" ? "danger" : t.urgency === "medium" ? "warn" : ""}`, t.urgency));
        if (t.status !== "open") meta.append(el("span", "lmem-mini-badge good", t.status));
        if (t.pinned) meta.append(el("span", "lmem-mini-badge good", "pinned"));
        if (t.entities.length > 0) meta.append(el("span", undefined, t.entities.join(" · ")));
        main.append(meta, el("div", "lmem-item-title", t.title), el("div", "lmem-item-body", t.summary));

        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn("pin", t.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "thread", itemId: t.id, field: "pinned" }), `lmem-icon-btn-xs ${t.pinned ? "active" : ""}`),
          iconBtn("check", t.status === "open" ? "Resolve thread" : "Reopen thread", () => send({ type: "set_item_status", chatId: tl.chatId, itemKind: "thread", itemId: t.id, status: t.status === "open" ? "resolved" : "open" }), "lmem-icon-btn-xs good"),
          iconBtn("edit", "Edit thread", () => openItemModal("thread", t as unknown as Record<string, unknown>, t.id), "lmem-icon-btn-xs"),
        );
        box.append(main, rail);
        container.append(box);
      }
    } else if (ledgerSubTab === "anchors") {
      const items = Object.values(r.anchors)
        .filter(
          (a) =>
            (showResolved || a.status === "active") &&
            (!q ||
              a.quote.toLocaleLowerCase().includes(q) ||
              a.note.toLocaleLowerCase().includes(q) ||
              a.kind.toLocaleLowerCase().includes(q) ||
              a.entities.some((e) => e.toLocaleLowerCase().includes(q))),
        )
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) {
        container.append(
          el("div", "lmem-empty", "No matching verbatim anchors. Exact vows, nicknames, injuries, and key items survive Arc & Volume rollups verbatim."),
        );
        return;
      }
      for (const anchor of items) {
        const box = el("div", `lmem-item ${anchor.pinned ? "pinned" : ""} ${anchor.locked ? "locked" : ""}`.trim());
        const main = el("div", "lmem-item-main");
        const meta = el("div", "lmem-item-meta");
        meta.append(el("span", "lmem-mini-badge accent", anchor.kind));
        if (anchor.status !== "active") meta.append(el("span", "lmem-mini-badge good", anchor.status));
        if (anchor.pinned) meta.append(el("span", "lmem-mini-badge good", "pinned"));
        if (anchor.locked) meta.append(el("span", "lmem-mini-badge", "locked"));
        if (anchor.entities.length > 0) meta.append(el("span", undefined, anchor.entities.join(" · ")));
        main.append(meta, el("div", "lmem-quote", formatAnchorQuote(anchor.quote)));
        if (anchor.note) main.append(el("div", "lmem-hint", anchor.note));

        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn(
            "pin",
            anchor.pinned ? "Unpin anchor" : "Pin anchor",
            () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "anchor", itemId: anchor.id, field: "pinned" }),
            `lmem-icon-btn-xs ${anchor.pinned ? "active" : ""}`,
          ),
          iconBtn(
            "check",
            anchor.status === "active" ? "Mark anchor resolved" : "Reopen anchor",
            () => send({ type: "set_item_status", chatId: tl.chatId, itemKind: "anchor", itemId: anchor.id, status: anchor.status === "active" ? "resolved" : "active" }),
            "lmem-icon-btn-xs good",
          ),
          iconBtn("edit", "Edit anchor", () => openItemModal("anchor", anchor as unknown as Record<string, unknown>, anchor.id), "lmem-icon-btn-xs"),
          iconBtn("trash", "Delete anchor", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "anchor", itemId: anchor.id }), "lmem-icon-btn-xs danger"),
        );
        box.append(main, rail);
        container.append(box);
      }
    } else if (ledgerSubTab === "secrets") {
      const items = Object.values(r.secrets)
        .filter((s) => (showResolved || s.status === "active") && (!q || s.summary.toLocaleLowerCase().includes(q)))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) {
        container.append(el("div", "lmem-empty", "No matching secrets. Secrets enforce strict epistemic boundaries so absent knowers never leak information."));
        return;
      }
      for (const s of items) {
        const box = el("div", `lmem-item ${s.pinned ? "pinned" : ""} ${s.locked ? "locked" : ""}`.trim());
        const main = el("div", "lmem-item-main");
        const meta = el("div", "lmem-item-meta");
        meta.append(el("span", `lmem-mini-badge ${s.status === "active" ? "accent" : "good"}`, s.status === "active" ? "epistemic guard" : s.status));
        if (s.pinned) meta.append(el("span", "lmem-mini-badge warn", "force inject"));
        main.append(meta, el("div", "lmem-item-body", s.summary));

        const ep = el("div", "lmem-epistemic-box");
        const r1 = el("div", "lmem-epistemic-row");
        r1.append(el("span", "lmem-epistemic-dot known"), el("span", "lmem-epistemic-label", "Known by"), document.createTextNode(s.knownBy.join(", ") || "—"));
        const r2 = el("div", "lmem-epistemic-row");
        r2.append(el("span", "lmem-epistemic-dot hidden"), el("span", "lmem-epistemic-label", "Hidden from"), document.createTextNode(s.concealedFrom.join(", ") || "—"));
        ep.append(r1, r2);
        if (s.falseBeliefs.length > 0) {
          const r3 = el("div", "lmem-epistemic-row");
          r3.append(
            el("span", "lmem-epistemic-dot false"),
            el("span", "lmem-epistemic-label", "False beliefs"),
            document.createTextNode(s.falseBeliefs.map((fb) => `${fb.actor} thinks "${fb.belief}"`).join("; ")),
          );
          ep.append(r3);
        }
        main.append(ep);

        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn("pin", s.pinned ? "Unpin" : "Force-pin into prompt", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "secret", itemId: s.id, field: "pinned" }), `lmem-icon-btn-xs ${s.pinned ? "active" : ""}`),
          iconBtn("check", s.status === "active" ? "Mark revealed" : "Re-hide secret", () => send({ type: "set_item_status", chatId: tl.chatId, itemKind: "secret", itemId: s.id, status: s.status === "active" ? "revealed" : "active" }), "lmem-icon-btn-xs good"),
          iconBtn("edit", "Edit secret", () => openItemModal("secret", s as unknown as Record<string, unknown>, s.id), "lmem-icon-btn-xs"),
          iconBtn("trash", "Delete secret", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "secret", itemId: s.id }), "lmem-icon-btn-xs danger"),
        );
        box.append(main, rail);
        container.append(box);
      }
    } else {
      const items = Object.values(r.relations)
        .filter((rel) => (showResolved || rel.status === "active") && (!q || `${rel.from} ${rel.to} ${rel.stance} ${rel.summary}`.toLocaleLowerCase().includes(q)))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) {
        container.append(el("div", "lmem-empty", "No matching relations."));
        return;
      }
      for (const rel of items) {
        const box = el("div", `lmem-item ${rel.pinned ? "pinned" : ""} ${rel.locked ? "locked" : ""}`.trim());
        const main = el("div", "lmem-item-main");
        const meta = el("div", "lmem-item-meta");
        meta.append(el("strong", "lmem-item-title", `${rel.from} → ${rel.to}`), el("span", "lmem-mini-badge accent", rel.stance));
        main.append(meta, el("div", "lmem-item-body", rel.summary));

        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn("pin", rel.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "relation", itemId: rel.id, field: "pinned" }), `lmem-icon-btn-xs ${rel.pinned ? "active" : ""}`),
          iconBtn("edit", "Edit relation", () => openItemModal("relation", rel as unknown as Record<string, unknown>, rel.id), "lmem-icon-btn-xs"),
          iconBtn("trash", "Delete relation", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "relation", itemId: rel.id }), "lmem-icon-btn-xs danger"),
        );
        box.append(main, rail);
        container.append(box);
      }
    }
  }

  function renderLedgerView(): HTMLElement {
    const view = el("div", "lmem-view");
    const tl = state?.timeline;
    if (!tl) return view;
    const r = tl.reduced;

    const sub = el("div", "lmem-subnav");
    const tabs: Array<{ id: LedgerSubTab; label: string }> = [
      { id: "facts", label: `Facts (${Object.values(r.facts).filter((f) => f.status === "active").length})` },
      { id: "threads", label: `Threads (${Object.values(r.threads).filter((t) => t.status === "open").length})` },
      { id: "anchors", label: `Anchors (${Object.values(r.anchors).filter((a) => a.status === "active").length})` },
      { id: "secrets", label: `Secrets (${Object.values(r.secrets).filter((s) => s.status === "active").length})` },
      { id: "relations", label: `Relations (${Object.values(r.relations).filter((rel) => rel.status === "active").length})` },
    ];
    for (const t of tabs) {
      const b = el("button", ledgerSubTab === t.id ? "lmem-subnav-btn active" : "lmem-subnav-btn", t.label);
      b.type = "button";
      b.addEventListener("click", () => {
        ledgerSubTab = t.id;
        render();
      });
      sub.append(b);
    }
    view.append(sub);

    const bar = el("div", "lmem-toolbar");
    const searchWrap = el("div", "lmem-search-wrap");
    searchWrap.append(icon("search", true));
    const search = el("input", "lmem-input");
    search.placeholder = `Search ${ledgerSubTab}…`;
    search.value = searchFilter;
    search.addEventListener("input", () => {
      searchFilter = search.value;
      if (ledgerListHost) renderLedgerItemsInto(ledgerListHost);
    });
    searchWrap.append(search);

    const addKind: ManualItemKind =
      ledgerSubTab === "facts"
        ? "fact"
        : ledgerSubTab === "threads"
          ? "thread"
          : ledgerSubTab === "anchors"
            ? "anchor"
            : ledgerSubTab === "secrets"
              ? "secret"
              : "relation";
    bar.append(
      searchWrap,
      btn(showResolved ? "Closed: On" : "Closed", () => {
        showResolved = !showResolved;
        render();
      }, showResolved ? "default" : "quiet", { small: true }),
      btn("Add", () => openItemModal(addKind), "primary", { small: true, icon: "plus" }),
    );
    view.append(bar);

    ledgerListHost = el("div", "lmem-form");
    renderLedgerItemsInto(ledgerListHost);
    view.append(ledgerListHost);
    return view;
  }

  function renderPreviewView(): HTMLElement {
    const view = el("div", "lmem-view");
    const tl = state?.timeline;
    if (!tl) return view;

    const headRow = el("div", "lmem-card-head");
    const headTitle = el("span", "lmem-section-title");
    headTitle.append(icon("preview", true), document.createTextNode("Two-Zone Prompt & Cache Inspector"));
    headRow.append(
      headTitle,
      btn(
        "Compute Live Preview",
        async () => {
          try {
            const res = await request<Extract<BackendToFrontend, { type: "preview_result" }>>({
              type: "preview_prompt",
              requestId: createReqId(),
              chatId: tl.chatId,
            });
            previewData = res.preview;
            render();
          } catch (err) {
            showNotice("error", err instanceof Error ? err.message : String(err));
          }
        },
        "primary",
        { small: true, icon: "zap" },
      ),
    );
    view.append(headRow);

    const p = previewData ?? state?.lastPreview ?? null;
    if (!p) {
      view.append(el("div", "lmem-empty", "Click 'Compute Live Preview' to inspect exact Zone A (Prefix-Cached) and Zone B (Late-Tail Dynamic) injection, token budgets, and epistemic filtering."));
      return view;
    }

    // Visual Two-Zone Bar Card
    const summaryCard = el("div", "lmem-card lmem-card-accent");
    const prefixRatio = Math.max(0, Math.min(1, p.estimatedCacheRatio));
    const totalEstTokens = Math.max(1, p.compiledChronicleTokens + p.dynamicTokens + Math.round(p.rawHistoryTokens * (1 - p.compressionRatio)));
    const dynamicRatio = Math.min(1 - prefixRatio, p.dynamicTokens / totalEstTokens);
    const tailRatio = Math.max(0, 1 - prefixRatio - dynamicRatio);

    const bar = el("div", "lmem-zone-bar");
    const segA = el("div", "lmem-zone-seg prefix");
    segA.style.width = pct(prefixRatio);
    const segB = el("div", "lmem-zone-seg dynamic");
    segB.style.width = pct(dynamicRatio);
    const segC = el("div", "lmem-zone-seg tail");
    segC.style.width = pct(tailRatio);
    bar.append(segA, segB, segC);

    const legend = el("div", "lmem-zone-legend");
    const addLeg = (color: string, label: string) => {
      const item = el("span", "lmem-legend-item");
      const sw = el("span", "lmem-legend-swatch");
      sw.style.background = color;
      item.append(sw, document.createTextNode(label));
      legend.append(item);
    };
    addLeg("var(--lmem-success)", `Zone A Cached Prefix (${pct(prefixRatio)})`);
    addLeg("var(--lmem-accent)", `Zone B Dynamic (${p.dynamicTokens}t)`);
    addLeg("var(--lmem-dim)", `Trailing Verbatim`);

    const meta = el("div", "lmem-item-meta");
    meta.append(
      pill(`Compression: ${pct(p.compressionRatio)}`, "accent"),
      pill(`Placement: ${p.dynamicPlacement}`),
      pill(`Omitted Secrets: ${p.recallDebug.omittedSecretCount}`, p.recallDebug.omittedSecretCount > 0 ? "good" : "default"),
    );
    summaryCard.append(
      bar,
      legend,
      meta,
      el("div", "lmem-hint", `Present Cast: ${p.recallDebug.presentCast.join(", ") || "(none detected)"} · Prefix Hash: ${p.prefixHash}`),
    );
    view.append(summaryCard);

    // Zone A Preview
    const zoneA = el("div", "lmem-card");
    const zoneAText = [
      ...p.splicedVolumes.map((v) => `[Volume ${v.number}: ${v.title}] (${v.tokens}t)\n${v.summary}`),
      ...p.splicedArcs.map((a) => `[Arc ${a.number}: ${a.title}] (${a.tokens}t)\n${a.summary}`),
      ...p.splicedChapters.map((c) => `[Chapter ${c.number}: ${c.title}] (${c.tokens}t)\n${c.summary}`),
    ].join("\n\n");
    const zoneAHead = el("div", "lmem-card-head");
    zoneAHead.append(el("span", "lmem-section-title", `Zone A — Splice-in-Place Prefix (${p.splicedVolumes.length}V · ${p.splicedArcs.length}A · ${p.splicedChapters.length}C)`));
    if (zoneAText) {
      zoneAHead.append(
        iconBtn("copy", "Copy Zone A text", async () => {
          if (await copyToClipboard(zoneAText)) showNotice("success", "Copied Zone A chronicle.");
        }, "lmem-icon-btn-xs"),
      );
    }
    zoneA.append(zoneAHead);
    zoneA.append(
      zoneAText
        ? el("pre", "lmem-code", zoneAText)
        : el("div", "lmem-hint", "No sealed chapters, arcs, or volumes spliced yet; all chat turns pass verbatim."),
    );
    view.append(zoneA);

    // Zone B Preview
    const zoneB = el("div", "lmem-card");
    const zoneBHead = el("div", "lmem-card-head");
    zoneBHead.append(el("span", "lmem-section-title", `Zone B — Dynamic Late-Tail Recall (${p.dynamicTokens}t)`));
    if (p.dynamicBlock) {
      zoneBHead.append(
        iconBtn("copy", "Copy Zone B text", async () => {
          if (await copyToClipboard(p.dynamicBlock!)) showNotice("success", "Copied Zone B recall block.");
        }, "lmem-icon-btn-xs"),
      );
    }
    zoneB.append(
      zoneBHead,
      el("pre", "lmem-code", p.dynamicBlock ?? "(Empty — no active facts, anchors, threads, relations, or eligible secrets yet.)"),
    );

    // Expandable Recall Scoring Debug
    const dbg = p.recallDebug;
    const dbgDet = el("details", "lmem-provenance");
    dbgDet.append(
      el(
        "summary",
        undefined,
        `Recall scoring breakdown (${dbg.includedAnchors.length} anchors · ${dbg.includedSecrets.length} secrets · ${dbg.includedThreads.length} threads · ${dbg.includedRelations.length} rels · ${dbg.includedFacts.length} facts)`,
      ),
    );
    const dbgLines = [
      ...dbg.includedAnchors.map((a) => `[anchor score=${a.score}] ${formatAnchorQuote(a.quote)}`),
      ...dbg.includedSecrets.map((s) => `[secret score=${s.score}] ${s.summary} (known: ${s.knownBy.join(", ")})`),
      ...dbg.includedThreads.map((t) => `[thread score=${t.score}] ${t.title}`),
      ...dbg.includedRelations.map((r) => `[relation score=${r.score}] ${r.label}`),
      ...dbg.includedFacts.map((f) => `[fact score=${f.score}] ${f.text}`),
    ];
    dbgDet.append(el("blockquote", undefined, dbgLines.length > 0 ? dbgLines.join("\n") : "No entries scored."));
    zoneB.append(dbgDet);
    view.append(zoneB);

    return view;
  }

  function renderDiagnosticsView(): HTMLElement {
    const view = el("div", "lmem-view");
    const tl = state?.timeline;
    if (!tl) return view;

    // Schedule summary linking straight to Settings (single source of truth!)
    const s = state?.settings;
    const schedCard = el("div", "lmem-card");
    const schedHead = el("div", "lmem-card-head");
    schedHead.append(
      el("span", "lmem-section-title", "Active Schedule"),
      btn("Configure Schedule", () => { activeTab = "settings"; render(); }, "quiet", { small: true, icon: "settings" }),
    );
    const batchLabel = s
      ? s.sealOnSceneShifts && s.minChapterMessages !== s.maxChapterMessages
        ? `${s.minChapterMessages}–${s.maxChapterMessages}`
        : `${s.maxChapterMessages}`
      : "—";
    const schedText =
      tl.updateMode === "windowed" && s
        ? `Windowed: waits for ${s.verbatimTailMessages + s.maxChapterMessages} unsummarized messages → extracts & seals the oldest ${batchLabel}, keeping the newest ${s.verbatimTailMessages} untouched.`
        : tl.updateMode === "lagged"
          ? `Lagged: extracts ${Math.max(1, tl.updateLagTurns || 2)} turn(s) behind the newest reply.`
          : tl.updateMode === "manual"
            ? "Manual: runs only when you click Sync."
            : s
              ? `Immediate: extracts after each reply; seals oldest ${batchLabel} once ${s.verbatimTailMessages + s.maxChapterMessages} unsummarized messages build up.`
              : "Immediate mode.";
    schedCard.append(schedHead, el("div", "lmem-hint", schedText));
    view.append(schedCard);

    // Portability & Maintenance
    const toolsCard = el("div", "lmem-card");
    toolsCard.append(el("span", "lmem-section-title", "Portability & Maintenance"));
    const bar = el("div", "lmem-toolbar");
    bar.append(
      btn("Export JSON", async () => {
        try {
          const res = await request<Extract<BackendToFrontend, { type: "archive_export" }>>({
            type: "export_archive",
            requestId: createReqId(),
            chatId: tl.chatId,
          });
          downloadJson(`lumimemory-${tl.chatId.slice(0, 8)}.json`, res.archive);
          showNotice("success", "LumiMemory archive exported.");
        } catch (err) {
          showNotice("error", err instanceof Error ? err.message : String(err));
        }
      }, "default", { small: true, icon: "download" }),
      btn("Import JSON", () => {
        const picker = el("input");
        picker.type = "file";
        picker.accept = ".json,application/json";
        picker.addEventListener("change", async () => {
          const file = picker.files?.[0];
          if (!file) return;
          try {
            const parsed = JSON.parse(await file.text()) as LedgerArchiveV1;
            const mode = parsed.sourceChatId === tl.chatId ? "full" : "checkpoint";
            send({ type: "import_archive", requestId: createReqId(), chatId: tl.chatId, archive: parsed, mode });
          } catch (err) {
            showNotice("error", err instanceof Error ? err.message : "Could not parse archive JSON.");
          }
        });
        picker.click();
      }, "default", { small: true, icon: "upload" }),
      btn("Export World Book", async () => {
        try {
          await request({ type: "export_worldbook", requestId: createReqId(), chatId: tl.chatId });
        } catch (err) {
          showNotice("error", err instanceof Error ? err.message : String(err));
        }
      }, "default", { small: true, icon: "book" }),
      btn("Rebuild Unlocked", () => send({ type: "rebuild", chatId: tl.chatId }), "danger", { small: true }),
      btn("Deactivate", () => send({ type: "deactivate", chatId: tl.chatId }), "quiet", { small: true }),
    );
    toolsCard.append(bar);
    view.append(toolsCard);

    // Permissions & Capabilities Grid
    const capCard = el("div", "lmem-card");
    capCard.append(el("span", "lmem-section-title", "Host Permissions"));
    const capGrid = el("div", "lmem-cap-grid");
    const pState = state?.permissions;
    const capList: Array<[string, boolean]> = [
      ["interceptor", Boolean(pState?.interceptor)],
      ["generation", Boolean(pState?.generation)],
      ["chat_mutation", Boolean(pState?.chatMutation)],
      ["chats", Boolean(pState?.chats)],
      ["decisions", Boolean(pState?.decisions)],
      ["embeddings", Boolean(pState?.embeddings)],
      ["world_books", Boolean(pState?.worldBooks)],
    ];
    for (const [name, granted] of capList) {
      const row = el("div", granted ? "lmem-cap granted" : "lmem-cap");
      row.append(el("span", "lmem-cap-dot"), el("span", undefined, name), el("strong", undefined, granted ? "ok" : "off"));
      capGrid.append(row);
    }
    capCard.append(capGrid);
    view.append(capCard);

    // KV Cache Turn Log
    const cacheCard = el("div", "lmem-card");
    cacheCard.append(el("span", "lmem-section-title", `KV Cache Telemetry (${tl.cache.totalTurns} turns)`));
    if (tl.cache.recentTurns.length === 0) {
      cacheCard.append(el("div", "lmem-empty", "Generate replies in this chat to track live KV prefix cache stability."));
    } else {
      for (const turn of [...tl.cache.recentTurns].reverse().slice(0, 8)) {
        const row = el("div", "lmem-item");
        const main = el("div", "lmem-item-main");
        const meta = el("div", "lmem-item-meta");
        meta.append(
          pill(
            turn.reason,
            turn.reason === "cache_hit" ? "good" : turn.reason.includes("consolidated") || turn.reason === "chapter_sealed" ? "accent" : "warn",
          ),
          el("span", undefined, `Cached: ${pct(turn.cachedPrefixRatio)}`),
          el("span", undefined, `Saved: ${pct(turn.compressionRatio)}`),
          el("span", undefined, `${turn.splicedVolumeCount ?? 0}V/${turn.splicedArcCount}A/${turn.splicedChapterCount}C`),
        );
        const meter = el("div", "lmem-meter");
        const fill = el("div", `lmem-meter-fill ${turn.reason === "cache_hit" ? "good" : ""}`.trim());
        fill.style.width = pct(turn.cachedPrefixRatio);
        meter.append(fill);
        main.append(meta, meter);
        row.append(main);
        cacheCard.append(row);
      }
    }
    view.append(cacheCard);

    // Sidecar Runs
    const runsCard = el("div", "lmem-card");
    runsCard.append(el("span", "lmem-section-title", "Recent Sidecar Runs"));
    const runs = state?.recentRuns ?? [];
    if (runs.length === 0) {
      runsCard.append(el("div", "lmem-empty", "No sidecar calls recorded in this session yet."));
    } else {
      for (const run of runs.slice(0, 10)) {
        const item = el("div", "lmem-item");
        const main = el("div", "lmem-item-main");
        const meta = el("div", "lmem-item-meta");
        meta.append(
          pill(run.operation, run.ok ? "good" : "danger"),
          el("span", undefined, `${run.durationMs}ms`),
          el("span", "lmem-mini-badge", run.structuredSource),
        );
        if (run.model) meta.append(el("span", undefined, run.model));
        if (run.inputTokens !== null) meta.append(el("span", undefined, `${run.inputTokens} in`));
        main.append(meta, el("div", "lmem-item-body", run.error ?? run.summary));
        item.append(main);
        runsCard.append(item);
      }
    }
    view.append(runsCard);
    return view;
  }

  function renderSettingsView(): HTMLElement {
    const view = el("div", "lmem-view");
    if (!state || !settingsDraft) return view;
    const draft = settingsDraft;

    // Top Save Status Bar
    const topBar = el("div", "lmem-card-head");
    const saveBadge = el("span", "lmem-pill lmem-pill-good", "All changes saved");
    saveStatusNode = saveBadge;
    updateSavePill();
    topBar.append(
      saveBadge,
      btn("Save Now", () => void persistDraftSettings(true), "primary", { small: true, icon: "check" }),
    );
    view.append(topBar);

    // Card 1: Sidecar Model & Connection (with native mountSelect & mountModelCombobox!)
    const card1 = el("div", "lmem-card");
    card1.append(el("span", "lmem-section-title", "Sidecar Connection & Model"));

    const connField = el("div", "lmem-field");
    connField.append(el("label", "lmem-label", "Connection Profile"));
    const connSlot = el("div", "lmem-control-slot");
    const connOptions: SpindleSelectOption[] = state.connections.map((c) => ({
      value: c.id,
      label: c.name,
      sublabel: `${c.provider} · ${c.model}`,
      group: c.provider,
    }));
    const onConnChange = (val: string) => {
      draft.controllerConnectionId = val || null;
      scheduleAutoSave();
      render(); // Remount model combobox against newly selected connection.
    };
    const connFallback = () => {
      connSlot.innerHTML = "";
      const sel = el("select", "lmem-select");
      const defOpt = el("option", undefined, "Use Active / Chat Connection");
      defOpt.value = "";
      sel.append(defOpt);
      for (const c of state!.connections) {
        const opt = el("option", undefined, `${c.name} (${c.provider} · ${c.model})`);
        opt.value = c.id;
        if (draft.controllerConnectionId === c.id) opt.selected = true;
        sel.append(opt);
      }
      sel.addEventListener("change", () => onConnChange(sel.value));
      connSlot.append(sel);
    };
    if (typeof ctx.components?.mountSelect === "function") {
      queueMount(
        () =>
          ctx.components.mountSelect(connSlot, {
            value: draft.controllerConnectionId ?? "",
            options: connOptions,
            placeholder: "Use Active / Chat Connection",
            searchPlaceholder: "Search connections…",
            emptyMessage: "No LLM connections found.",
            clearable: true,
            clearLabel: "Use Active / Chat Connection",
            ariaLabel: "Sidecar connection profile",
            onChange: onConnChange,
          }),
        connFallback,
      );
    } else {
      connFallback();
    }
    connField.append(connSlot);

    const modelField = el("div", "lmem-field");
    modelField.append(el("label", "lmem-label", "Model Override"));
    const modelSlot = el("div", "lmem-control-slot");
    const selectedConn = state.connections.find((c) => c.id === draft.controllerConnectionId);
    const onModelChange = (val: string) => {
      draft.controllerModel = val.trim();
      scheduleAutoSave();
    };
    const modelFallback = () => {
      modelSlot.innerHTML = "";
      const inp = el("input", "lmem-input");
      inp.placeholder = selectedConn?.model || "Leave blank to use connection default";
      inp.value = draft.controllerModel;
      inp.addEventListener("input", () => onModelChange(inp.value));
      modelSlot.append(inp);
    };
    if (typeof ctx.components?.mountModelCombobox === "function") {
      queueMount(
        () =>
          ctx.components.mountModelCombobox(modelSlot, {
            value: draft.controllerModel,
            connection: draft.controllerConnectionId
              ? { kind: "llm", id: draft.controllerConnectionId }
              : { kind: "llm" },
            appearance: "standard",
            placeholder: selectedConn?.model || "Use connection default",
            browseHint: selectedConn?.model
              ? `Connection default: ${selectedConn.model}`
              : "Leave blank to use the active connection's default model.",
            emptyMessage: "No models returned by this connection.",
            disabled: !state?.permissions.generation,
            onChange: onModelChange,
          }),
        modelFallback,
      );
    } else {
      modelFallback();
    }
    modelField.append(modelSlot);

    const testRow = el("div", "lmem-toolbar");
    testRow.append(
      btn(
        "Test Sidecar",
        async () => {
          testResult = null;
          try {
            const res = await request<Extract<BackendToFrontend, { type: "test_controller_result" }>>({
              type: "test_controller",
              requestId: createReqId(),
              chatId: state?.activeChatId ?? null,
              settings: draft,
            });
            testResult = { ok: res.ok, message: `${res.message}${res.model ? ` (${res.model})` : ""}` };
            render();
          } catch (err) {
            testResult = { ok: false, message: err instanceof Error ? err.message : String(err) };
            render();
          }
        },
        "default",
        { small: true, icon: "zap" },
      ),
    );
    if (testResult) {
      testRow.append(pill(testResult.ok ? "Connected" : "Failed", testResult.ok ? "good" : "danger"), el("span", "lmem-hint", testResult.message));
    }

    card1.append(
      connField,
      modelField,
      renderSwitchControl("Minimize Sidecar Thinking", "Turns thinking off, or uses low-effort adaptive thinking on models that require it (e.g. Claude).", draft.disableControllerReasoning, (v) => {
        draft.disableControllerReasoning = v;
        scheduleAutoSave();
      }),
      testRow,
    );
    view.append(card1);

    // Card 2: Unified Schedule & Chapter Window (direct Trigger At + Summarize Oldest inputs!)
    const card2 = el("div", "lmem-card");
    const card2Head = el("div", "lmem-card-head");
    card2Head.append(el("span", "lmem-section-title", "Schedule & Chapter Window"));
    card2.append(card2Head);

    const tl = state.timeline;
    const currentMode: LedgerUpdateMode = tl?.updateMode ?? "immediate";

    // Quick starting presets (labeled directly by Trigger / Summarize numbers!)
    const presetRow = el("div", "lmem-preset-row");
    const applyPreset = (
      label: string,
      patch: Partial<LumiMemorySettings>,
      updateMode?: LedgerUpdateMode,
    ) => {
      Object.assign(draft, patch);
      if (updateMode && state?.activeChatId) {
        send({ type: "set_update_policy", chatId: state.activeChatId, mode: updateMode, lagTurns: 0 });
      }
      scheduleAutoSave();
      render();
      showNotice("info", `Applied "${label}" preset.`);
    };
    const makePreset = (label: string, patch: Partial<LumiMemorySettings>, mode?: LedgerUpdateMode) => {
      const chip = el("button", "lmem-preset-chip", label);
      chip.type = "button";
      chip.addEventListener("click", () => applyPreset(label, patch, mode));
      return chip;
    };
    presetRow.append(
      makePreset("40 / 20 Window", { verbatimTailMessages: 20, minChapterMessages: 20, maxChapterMessages: 20, sealOnSceneShifts: false, dynamicTokenBudget: 1600 }, "windowed"),
      makePreset("24 / 16 Scene-Aware", { verbatimTailMessages: 8, minChapterMessages: 8, maxChapterMessages: 16, sealOnSceneShifts: true, dynamicTokenBudget: 1400 }, "immediate"),
      makePreset("30 / 20 Marathon", { verbatimTailMessages: 10, minChapterMessages: 12, maxChapterMessages: 20, chaptersPerArc: 4, arcsPerVolume: 3, sealOnSceneShifts: true }),
      makePreset("16 / 10 Tight", { verbatimTailMessages: 6, minChapterMessages: 6, maxChapterMessages: 10, dynamicTokenBudget: 900 }),
    );
    card2.append(presetRow);

    // Direct 2-box window controls: Trigger at [ 40 ] | Summarize oldest [ 20 ]
    let currentTrigger = Math.max(6, draft.verbatimTailMessages + draft.maxChapterMessages);
    const viz = el("div", "lmem-window-viz");
    const vizBar = el("div", "lmem-window-bar");
    const sealSeg = el("div", "lmem-window-seg seal");
    const keepSeg = el("div", "lmem-window-seg keep");
    vizBar.append(sealSeg, keepSeg);
    const vizSummary = el("div", "lmem-window-summary");
    viz.append(vizBar, vizSummary);

    const refreshWindowViz = () => {
      const tail = Math.max(2, Math.round(draft.verbatimTailMessages || 2));
      const maxC = Math.max(4, Math.round(draft.maxChapterMessages || 4));
      const minC = draft.sealOnSceneShifts ? Math.min(maxC, Math.max(4, Math.round(draft.minChapterMessages || 4))) : maxC;
      const triggerMax = tail + maxC;
      const triggerMin = tail + minC;
      const sealLabel = minC === maxC ? `${maxC}` : `${minC}–${maxC}`;
      const triggerLabel = triggerMin === triggerMax ? `${triggerMax}` : `${triggerMin}–${triggerMax}`;

      sealSeg.style.flexGrow = String(maxC);
      keepSeg.style.flexGrow = String(tail);
      sealSeg.textContent = `Summarize oldest ${sealLabel}`;
      keepSeg.textContent = `Keep newest ${tail}`;

      vizSummary.innerHTML = "";
      const add = (txt: string, bold = false) => {
        vizSummary.append(bold ? el("strong", undefined, txt) : document.createTextNode(txt));
      };
      if (currentMode === "windowed") {
        add("Zero sidecar calls until ");
        add(`${triggerLabel} unsummarized messages`, true);
        add(" accumulate → summarizes the ");
        add(`oldest ${sealLabel}`, true);
        add(" and leaves the ");
        add(`newest ${tail}`, true);
        add(" untouched.");
      } else if (currentMode === "manual") {
        add("Runs only when you click Sync. Summarizes the ");
        add(`oldest ${sealLabel}`, true);
        add(" and keeps the ");
        add(`newest ${tail}`, true);
        add(" untouched.");
      } else if (currentMode === "lagged") {
        add(`Extracts facts ${Math.max(1, tl?.updateLagTurns || 2)} turn(s) behind. Seals `);
        add(`oldest ${sealLabel}`, true);
        add(" once ");
        add(`${triggerLabel} messages`, true);
        add(" accumulate.");
      } else {
        add("Extracts facts after every reply. Seals ");
        add(`oldest ${sealLabel}`, true);
        add(" once ");
        add(`${triggerLabel} messages`, true);
        add(" accumulate (keeps ");
        add(`newest ${tail}`, true);
        add(" untouched).");
      }
    };
    refreshWindowViz();

    const primaryWindowRow = el("div", "lmem-field-row");
    primaryWindowRow.append(
      renderNumberField(
        "Trigger at (messages)",
        currentTrigger,
        6,
        200,
        1,
        true,
        (n) => {
          currentTrigger = Math.max(6, n);
          if (draft.maxChapterMessages > currentTrigger - 2) {
            draft.maxChapterMessages = Math.max(4, currentTrigger - 2);
            if (!draft.sealOnSceneShifts || draft.minChapterMessages > draft.maxChapterMessages) {
              draft.minChapterMessages = draft.maxChapterMessages;
            }
          }
          draft.verbatimTailMessages = Math.max(2, currentTrigger - draft.maxChapterMessages);
          refreshWindowViz();
          scheduleAutoSave();
        },
        "Run chapter summary once this many unsummarized messages exist.",
      ),
      renderNumberField(
        "Summarize oldest (messages)",
        draft.maxChapterMessages,
        4,
        120,
        1,
        true,
        (n) => {
          draft.maxChapterMessages = Math.max(4, n);
          if (!draft.sealOnSceneShifts) {
            draft.minChapterMessages = draft.maxChapterMessages;
          } else if (draft.minChapterMessages > draft.maxChapterMessages) {
            draft.minChapterMessages = draft.maxChapterMessages;
          }
          if (currentTrigger < draft.maxChapterMessages + 2) {
            currentTrigger = draft.maxChapterMessages + 2;
          }
          draft.verbatimTailMessages = Math.max(2, currentTrigger - draft.maxChapterMessages);
          refreshWindowViz();
          scheduleAutoSave();
        },
        "How many of the oldest messages get compressed into a chapter.",
      ),
    );
    card2.append(primaryWindowRow);

    if (draft.sealOnSceneShifts) {
      card2.append(
        renderNumberField(
          "Earliest scene-break size (min messages)",
          draft.minChapterMessages,
          4,
          Math.max(4, draft.maxChapterMessages),
          1,
          true,
          (n) => {
            draft.minChapterMessages = Math.min(draft.maxChapterMessages, Math.max(4, n));
            refreshWindowViz();
            scheduleAutoSave();
          },
          "May seal early if a scene shift happens between this count and Summarize oldest.",
        ),
      );
    }

    card2.append(viz);

    // Mode selector (when background fact extraction runs)
    const modeField = el("div", "lmem-field");
    modeField.append(el("label", "lmem-label", "When should background extraction run?"));
    const modeGrid = el("div", "lmem-mode-grid");
    const modeLabels: Array<[LedgerUpdateMode, string]> = [
      ["windowed", "Window Only"],
      ["immediate", "Every Reply"],
      ["lagged", "Delay N Turns"],
      ["manual", "Manual Only"],
    ];
    for (const [mode, label] of modeLabels) {
      const b = el("button", currentMode === mode ? "lmem-mode-btn active" : "lmem-mode-btn", label);
      b.type = "button";
      b.disabled = !tl;
      b.addEventListener("click", () => {
        if (!tl) return;
        send({
          type: "set_update_policy",
          chatId: tl.chatId,
          mode,
          lagTurns: mode === "lagged" ? Math.max(1, tl.updateLagTurns || 2) : 0,
        });
      });
      modeGrid.append(b);
    }
    modeField.append(modeGrid);
    card2.append(modeField);

    if (tl && currentMode === "lagged") {
      card2.append(
        renderNumberField(
          "Delay behind latest reply (turns)",
          Math.max(1, tl.updateLagTurns || 2),
          1,
          20,
          1,
          true,
          (n) => {
            send({ type: "set_update_policy", chatId: tl.chatId, mode: "lagged", lagTurns: n });
          },
          "Lets you swipe recent replies freely before facts are extracted.",
        ),
      );
    }

    card2.append(
      renderSwitchControl(
        "Seal early at scene breaks",
        draft.decisionsEnabled
          ? "Uses your Decision model (~50ms) to cut chapters cleanly between scenes instead of mid-dialogue."
          : "Cuts chapters between scenes instead of mid-dialogue. Turn off for strict fixed counts.",
        draft.sealOnSceneShifts,
        (v) => {
          draft.sealOnSceneShifts = v;
          if (!v) draft.minChapterMessages = draft.maxChapterMessages;
          scheduleAutoSave();
          render();
        },
      ),
    );

    // Attached Decision Model controls (inside the Schedule card — no separate section!)
    const perTurnMode = currentMode === "immediate" || currentMode === "lagged";
    if (draft.sealOnSceneShifts || perTurnMode) {
      const activeGatesSummary = [
        draft.sealOnSceneShifts ? "Scene-break detection" : null,
        perTurnMode && draft.decisionSkipFiller ? "Filler-turn skip" : null,
      ].filter(Boolean);
      const decDesc =
        draft.sealOnSceneShifts && perTurnMode
          ? "Optional ~50ms classifier (Jev / Mercury Decide) that detects scene breaks and skips filler turns before calling the full sidecar LLM."
          : draft.sealOnSceneShifts
            ? "Optional ~50ms classifier (Jev / Mercury Decide) that detects clean scene breaks without running full sidecar LLM calls."
            : "Optional ~50ms classifier (Jev / Mercury Decide) that skips pure banter/filler turns before calling the full sidecar LLM.";

      card2.append(
        renderSwitchControl(
          "Use Decision model",
          decDesc,
          draft.decisionsEnabled,
          (v) => {
            draft.decisionsEnabled = v;
            scheduleAutoSave();
            render();
          },
        ),
      );

      if (draft.decisionsEnabled) {
        const sub = el("div", "lmem-subpanel");
        if (!state.permissions.decisions) {
          sub.append(pill("Grant 'decisions' permission in Lumiverse Extensions", "warn"));
        }

        const decConnField = el("div", "lmem-field");
        decConnField.append(el("label", "lmem-label", "Decision Connection"));
        const decConnSlot = el("div", "lmem-control-slot");
        const decOptions: SpindleSelectOption[] = (state.decisionConnections ?? []).map((c) => ({
          value: c.id,
          label: c.name,
          sublabel: `${c.provider} · ${c.model}`,
          group: c.provider,
        }));
        const onDecConnChange = (val: string) => {
          draft.decisionConnectionId = val || null;
          scheduleAutoSave();
        };
        const decFallback = () => {
          decConnSlot.innerHTML = "";
          const sel = el("select", "lmem-select");
          const defOpt = el("option", undefined, "Use Default Decision Connection");
          defOpt.value = "";
          sel.append(defOpt);
          for (const c of state!.decisionConnections ?? []) {
            const opt = el("option", undefined, `${c.name} (${c.provider} · ${c.model})`);
            opt.value = c.id;
            if (draft.decisionConnectionId === c.id) opt.selected = true;
            sel.append(opt);
          }
          sel.addEventListener("change", () => onDecConnChange(sel.value));
          decConnSlot.append(sel);
        };
        if (typeof ctx.components?.mountSelect === "function") {
          queueMount(
            () =>
              ctx.components.mountSelect(decConnSlot, {
                value: draft.decisionConnectionId ?? "",
                options: decOptions,
                placeholder: "Use Default Decision Connection",
                searchPlaceholder: "Search Decision connections…",
                emptyMessage: "No Decision connections configured in Lumiverse Settings.",
                clearable: true,
                clearLabel: "Use Default Decision Connection",
                ariaLabel: "Decision connection",
                onChange: onDecConnChange,
              }),
            decFallback,
          );
        } else {
          decFallback();
        }
        decConnField.append(decConnSlot);

        const decRow = el("div", "lmem-field-row");
        const decModelField = el("div", "lmem-field");
        decModelField.append(el("label", "lmem-label", "Decision Model Override"));
        const decModelIn = el("input", "lmem-input");
        decModelIn.placeholder = "Connection default";
        decModelIn.value = draft.decisionModel;
        decModelIn.addEventListener("input", () => {
          draft.decisionModel = decModelIn.value.trim();
          scheduleAutoSave();
        });
        decModelField.append(decModelIn);

        decRow.append(
          decModelField,
          renderNumberField(
            "Confidence floor",
            draft.decisionConfidenceFloor,
            0.5,
            0.95,
            0.05,
            false,
            (n) => {
              draft.decisionConfidenceFloor = n;
              scheduleAutoSave();
            },
            "Higher = stricter (default 0.65).",
          ),
        );

        const decTestRow = el("div", "lmem-toolbar");
        decTestRow.append(
          btn(
            "Test Decision Model",
            async () => {
              decisionTestResult = null;
              try {
                const res = await request<Extract<BackendToFrontend, { type: "test_decisions_result" }>>({
                  type: "test_decisions",
                  requestId: createReqId(),
                  settings: draft,
                });
                decisionTestResult = { ok: res.ok, message: `${res.message}${res.model ? ` (${res.model})` : ""}` };
                render();
              } catch (err) {
                decisionTestResult = { ok: false, message: err instanceof Error ? err.message : String(err) };
                render();
              }
            },
            "default",
            { small: true, icon: "zap" },
          ),
        );
        if (decisionTestResult) {
          decTestRow.append(
            pill(decisionTestResult.ok ? "OK" : "Failed", decisionTestResult.ok ? "good" : "danger"),
            el("span", "lmem-hint", decisionTestResult.message),
          );
        }

        sub.append(decConnField, decRow);
        if (perTurnMode) {
          sub.append(
            renderSwitchControl(
              "Skip filler turns",
              "Skips full sidecar LLM extraction on pure banter/atmosphere turns with no durable state change or verbatim anchor.",
              draft.decisionSkipFiller,
              (v) => {
                draft.decisionSkipFiller = v;
                scheduleAutoSave();
                render();
              },
            ),
          );
        }
        sub.append(
          el("div", "lmem-hint", `Active gates: ${activeGatesSummary.join(" + ") || "None"}.`),
          decTestRow,
        );
        card2.append(sub);
      }
    }
    view.append(card2);

    // Card 3: Core Memory Behavior
    const card3 = el("div", "lmem-card");
    card3.append(
      el("span", "lmem-section-title", "Memory Behavior"),
      renderSwitchControl("Only inject secrets when a knower is present", "Withholds unpinned secrets if nobody in the current scene knows them, preventing accidental metagaming.", draft.epistemicStrictMode, (v) => {
        draft.epistemicStrictMode = v;
        scheduleAutoSave();
      }),
      renderSwitchControl("Semantic memory search", "Uses Lumiverse embeddings (when enabled) to recall older plot callbacks.", draft.embeddingsEnabled, (v) => {
        draft.embeddingsEnabled = v;
        scheduleAutoSave();
      }),
    );
    view.append(card3);

    // Card 4: Collapsible Advanced Tuning
    const adv = el("details", "lmem-accordion");
    adv.open = advancedOpen;
    adv.addEventListener("toggle", () => {
      advancedOpen = adv.open;
    });
    const advHead = el("summary", "lmem-accordion-head");
    const advChev = icon("chevron", true);
    advChev.classList.add("lmem-chron-chevron");
    advHead.append(el("span", "lmem-section-title", "Advanced Tuning (Rollups, Cache & Model)"), advChev);

    const advBody = el("div", "lmem-accordion-body");
    const gRollup = el("div", "lmem-field-row");
    gRollup.append(
      renderNumberField("Chapters per Arc", draft.chaptersPerArc, 2, 16, 1, true, (n) => {
        draft.chaptersPerArc = n;
        scheduleAutoSave();
      }),
      renderNumberField("Arcs per Volume", draft.arcsPerVolume, 2, 12, 1, true, (n) => {
        draft.arcsPerVolume = n;
        scheduleAutoSave();
      }),
    );

    const gBudget = el("div", "lmem-field-row");
    gBudget.append(
      renderNumberField("Active memory budget (tokens)", draft.dynamicTokenBudget, 300, 8000, 100, true, (n) => {
        draft.dynamicTokenBudget = n;
        scheduleAutoSave();
      }),
      renderNumberField(
        "Messages after memory block",
        draft.lateTailDepth,
        1,
        10,
        1,
        true,
        (n) => {
          draft.lateTailDepth = n;
          scheduleAutoSave();
        },
        "Smaller = higher KV cache hit rate.",
      ),
    );

    const roleField = el("div", "lmem-field");
    roleField.append(el("label", "lmem-label", "Chronicle message role"));
    const roleSlot = el("div", "lmem-control-slot");
    const roleOptions: SpindleSelectOption[] = [
      { value: "system", label: "system", sublabel: "Default chronicle role" },
      { value: "assistant", label: "assistant", sublabel: "Best for Anthropic / strict roles" },
      { value: "user", label: "user", sublabel: "Alternative role" },
    ];
    const onRoleChange = (val: string) => {
      draft.chronicleRole = val as LumiMemorySettings["chronicleRole"];
      scheduleAutoSave();
    };
    const roleFallback = () => {
      roleSlot.innerHTML = "";
      const sel = el("select", "lmem-select");
      for (const o of roleOptions) {
        const opt = el("option", undefined, `${o.label} — ${o.sublabel ?? ""}`);
        opt.value = o.value;
        if (draft.chronicleRole === o.value) opt.selected = true;
        sel.append(opt);
      }
      sel.addEventListener("change", () => onRoleChange(sel.value));
      roleSlot.append(sel);
    };
    if (typeof ctx.components?.mountSelect === "function") {
      queueMount(
        () => ctx.components.mountSelect(roleSlot, { value: draft.chronicleRole, options: roleOptions, ariaLabel: "Chronicle message role", onChange: onRoleChange }),
        roleFallback,
      );
    } else {
      roleFallback();
    }
    roleField.append(roleSlot);

    const placeField = el("div", "lmem-field");
    placeField.append(el("label", "lmem-label", "Active memory placement"));
    const placeSlot = el("div", "lmem-control-slot");
    const placeOptions: SpindleSelectOption[] = [
      { value: "late_tail", label: "Near end of chat (Best KV Cache)", sublabel: "Keeps ~90% prefix cached every turn" },
      { value: "before_verbatim", label: "Before recent verbatim turns", sublabel: "Right after sealed chapters" },
      { value: "system_top", label: "Top of system prompt", sublabel: "Legacy placement" },
    ];
    const onPlaceChange = (val: string) => {
      draft.injectionPlacement = val as LumiMemorySettings["injectionPlacement"];
      scheduleAutoSave();
    };
    const placeFallback = () => {
      placeSlot.innerHTML = "";
      const sel = el("select", "lmem-select");
      for (const o of placeOptions) {
        const opt = el("option", undefined, `${o.label} — ${o.sublabel ?? ""}`);
        opt.value = o.value;
        if (draft.injectionPlacement === o.value) opt.selected = true;
        sel.append(opt);
      }
      sel.addEventListener("change", () => onPlaceChange(sel.value));
      placeSlot.append(sel);
    };
    if (typeof ctx.components?.mountSelect === "function") {
      queueMount(
        () => ctx.components.mountSelect(placeSlot, { value: draft.injectionPlacement, options: placeOptions, ariaLabel: "Active memory placement", onChange: onPlaceChange }),
        placeFallback,
      );
    } else {
      placeFallback();
    }
    placeField.append(placeSlot);

    const gModel = el("div", "lmem-field-row");
    gModel.append(
      renderNumberField("Sidecar temperature", draft.controllerTemperature, 0, 1.5, 0.05, false, (n) => {
        draft.controllerTemperature = n;
        scheduleAutoSave();
      }),
      renderNumberField("Sidecar timeout (s)", draft.controllerTimeoutSeconds, 15, 300, 5, true, (n) => {
        draft.controllerTimeoutSeconds = n;
        scheduleAutoSave();
      }),
    );

    advBody.append(
      gRollup,
      gBudget,
      placeField,
      roleField,
      gModel,
      renderSwitchControl("Auto-seal chapters", "Automatically compress older turns behind recent messages.", draft.autoSealChapters, (v) => {
        draft.autoSealChapters = v;
        scheduleAutoSave();
      }),
      renderSwitchControl("Auto-consolidate Arcs", "Roll oldest chapters into Arcs while keeping anchors verbatim.", draft.autoConsolidateArcs, (v) => {
        draft.autoConsolidateArcs = v;
        scheduleAutoSave();
      }),
      renderSwitchControl("Auto-consolidate Volumes", "Roll oldest Arcs into Volumes for 1,000+ turn chats.", draft.autoConsolidateVolumes, (v) => {
        draft.autoConsolidateVolumes = v;
        scheduleAutoSave();
      }),
    );
    adv.append(advHead, advBody);
    view.append(adv);

    return view;
  }

  function render(): void {
    const prevScrollTop = drawer.root.scrollTop;
    destroyMountedComponents();
    saveStatusNode = null;
    ledgerListHost = null;
    root.innerHTML = "";

    root.append(renderHeader());

    if (state?.busy.working && state.busy.phase) {
      const live = el("div", "lmem-live-banner");
      live.append(el("span", "lmem-pulse"), el("span", undefined, state.busy.phase));
      root.append(live);
    }

    if (notice) {
      const box = el("div", `lmem-notice lmem-notice-${notice.tone}`);
      box.append(
        el("span", "lmem-notice-dot"),
        el("span", "lmem-notice-text", notice.message),
        iconBtn("close", "Dismiss notice", () => {
          notice = null;
          if (noticeTimer) {
            clearTimeout(noticeTimer);
            noticeTimer = null;
          }
          render();
        }, "lmem-icon-btn-xs"),
      );
      root.append(box);
    }

    if (state?.timeline?.error) {
      const errChatId = state.timeline.chatId;
      const errBox = el("div", "lmem-notice lmem-notice-error");
      errBox.append(
        el("span", "lmem-notice-dot"),
        el("span", "lmem-notice-text", state.timeline.error),
        iconBtn("close", "Clear error", () => {
          send({ type: "clear_error", chatId: errChatId });
        }, "lmem-icon-btn-xs"),
      );
      root.append(errBox);
    }

    const tl = state?.timeline;
    if (!tl || !tl.active) {
      if (activeTab === "settings") {
        const back = el("div", "lmem-toolbar");
        back.append(btn("← Back", () => { activeTab = "chronicle"; render(); }, "quiet", { small: true }));
        root.append(back, renderSettingsView());
      } else {
        root.append(renderActivationHero());
      }
      flushMounts();
      drawer.root.scrollTop = prevScrollTop;
      return;
    }

    const nav = el("nav", "lmem-nav");
    nav.setAttribute("aria-label", "LumiMemory views");
    const navItems: Array<{ id: MainTab; label: string; icon: string }> = [
      { id: "chronicle", label: "Chronicle", icon: "chronicle" },
      { id: "ledger", label: "Ledger", icon: "ledger" },
      { id: "preview", label: "Preview", icon: "preview" },
      { id: "diagnostics", label: "Health", icon: "health" },
      { id: "settings", label: "Settings", icon: "settings" },
    ];
    for (const item of navItems) {
      const b = el("button", activeTab === item.id ? "lmem-nav-btn active" : "lmem-nav-btn");
      b.type = "button";
      b.append(icon(item.icon, true), el("span", "lmem-nav-label", item.label));
      b.addEventListener("click", () => {
        activeTab = item.id;
        render();
      });
      nav.append(b);
    }
    root.append(nav);

    if (activeTab === "chronicle") root.append(renderChronicleView());
    else if (activeTab === "ledger") root.append(renderLedgerView());
    else if (activeTab === "preview") root.append(renderPreviewView());
    else if (activeTab === "diagnostics") root.append(renderDiagnosticsView());
    else root.append(renderSettingsView());

    flushMounts();
    drawer.root.scrollTop = prevScrollTop;
  }

  const unsubBackend = ctx.onBackendMessage((raw) => {
    const msg = raw as BackendToFrontend;
    if ("requestId" in msg && typeof msg.requestId === "string") {
      const pending = pendingRequests.get(msg.requestId);
      if (pending) {
        clearTimeout(pending.timer);
        pendingRequests.delete(msg.requestId);
        if (msg.type === "request_error") pending.reject(new Error(msg.message));
        else pending.resolve(msg);
      }
    }

    if (msg.type === "state") {
      if (state?.activeChatId !== msg.state.activeChatId) {
        previewData = null;
        openChronicleIds.clear();
      }
      state = msg.state;
      if (!settingsDraft || saveStatus === "saved") {
        settingsDraft = { ...msg.state.settings };
      }
      updateBadge();
      render();
    } else if (msg.type === "notice") {
      showNotice(msg.tone, msg.message);
    } else if (msg.type === "error") {
      showNotice("error", msg.message);
    }
  });
  cleanups.push(unsubBackend);

  cleanups.push(drawer.onActivate(syncContext));
  for (const ev of ["CHAT_SWITCHED", "CHAT_CHANGED"] as const) {
    cleanups.push(ctx.events.on(ev, () => setTimeout(syncContext, 0)));
  }
  cleanups.push(ctx.events.on("PERMISSION_CHANGED", syncContext));
  if (connectionsApi) {
    cleanups.push(
      connectionsApi.subscribe(() => {
        send({ type: "connection_context", activeConnectionId: activeConnectionId() });
      }),
    );
  }

  render();
  ctx.ready();
  const initial = safeActiveChat(ctx);
  send({
    type: "ready",
    chatId: initial.chatId,
    characterId: initial.characterId,
    activeConnectionId: activeConnectionId(),
  });

  return () => {
    if (noticeTimer) clearTimeout(noticeTimer);
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    destroyMountedComponents();
    for (const req of pendingRequests.values()) {
      clearTimeout(req.timer);
      req.reject(new Error("LumiMemory closed."));
    }
    pendingRequests.clear();
    for (const modal of openModals) modal.dismiss();
    openModals.clear();
    while (cleanups.length) {
      try {
        cleanups.pop()?.();
      } catch {
        // Best-effort cleanup.
      }
    }
    ctx.dom.cleanup();
  };
}
