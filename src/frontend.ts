import type { SpindleFrontendContext } from "lumiverse-spindle-types";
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
import { LUMI_MEMORY_GUIDE } from "./ui/guide";
import { LUMI_MEMORY_CSS } from "./ui/styles";

type MainTab = "chronicle" | "ledger" | "preview" | "diagnostics" | "settings";
type LedgerSubTab = "facts" | "threads" | "secrets" | "relations";

const LEDGER_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16"/><path d="M8.5 7.5h7"/><path d="M8.5 11.5h7"/><path d="M8.5 15.5h4.5"/></svg>`;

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

function btn(
  label: string,
  onClick: () => void,
  variant: "default" | "primary" | "danger" | "quiet" = "default",
  small = false,
): HTMLButtonElement {
  const classes = ["lmem-btn"];
  if (variant !== "default") classes.push(`lmem-btn-${variant}`);
  if (small) classes.push("lmem-btn-sm");
  const button = el("button", classes.join(" "), label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function pill(text: string, tone: "default" | "good" | "accent" | "warn" | "danger" = "default"): HTMLSpanElement {
  return el("span", tone === "default" ? "lmem-pill" : `lmem-pill lmem-pilmem-${tone}`, text);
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
    iconSvg: LEDGER_ICON,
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
  let settingsDirty = false;
  let testResult: { ok: boolean; message: string } | null = null;

  const pendingRequests = new Map<
    string,
    { resolve: (msg: BackendToFrontend) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();
  const openModals = new Set<ReturnType<typeof ctx.ui.showModal>>();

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

  function syncContext(): void {
    const active = safeActiveChat(ctx);
    send({
      type: "refresh",
      chatId: active.chatId,
      characterId: active.characterId,
      activeConnectionId: activeConnectionId(),
    });
  }

  function openModal(title: string, build: (body: HTMLElement, close: () => void) => void): void {
    const content = el("div", "lmem-root lmem-form");
    const modal = ctx.ui.showModal({
      title,
      width: 480,
      maxHeight: 580,
    });
    modal.root.appendChild(content);
    openModals.add(modal);
    const close = () => {
      openModals.delete(modal);
      modal.dismiss();
    };
    build(content, close);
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
        wrap("Present Cast (comma-separated)", castIn, "Used for epistemic secret isolation & 1-hop entity recall."),
        wrap("Atmosphere / Mood", moodIn),
      );
      const row = el("div", "lmem-toolbar");
      row.append(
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
        ),
        btn("Cancel", close, "quiet"),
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
          wrap("Known By (comma-separated)", knownIn, "In strict epistemic mode, secret is only injected when a knower is present."),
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
      } else if (kind === "anchor") {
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
          wrap("Exact Verbatim Detail / Quote", quoteIn, "Never re-summarized across Chapter → Arc rollups."),
          wrap("Context Note", noteIn),
          wrap("Entities (comma-separated)", entIn),
        );
      }

      const row = el("div", "lmem-toolbar");
      row.append(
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
            } else if (kind === "anchor") {
              data.kind = fields.kind.value;
              data.quote = fields.quote.value.trim();
              data.note = fields.note.value.trim();
              data.entities = splitCsv(fields.entities.value);
            }
            send({ type: "upsert_item", chatId: tl.chatId, itemKind: kind, itemId, data });
            close();
          },
          "primary",
        ),
        btn("Cancel", close, "quiet"),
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
      const lockCheck = el("input");
      lockCheck.type = "checkbox";
      lockCheck.checked = chapter.locked;
      const lockRow = el("label", "lmem-toggle");
      const copy = el("div", "lmem-toggle-copy");
      copy.append(el("strong", undefined, "Lock Chapter"), el("span", undefined, "Prevents automatic pruning or rebuild overwrites."));
      lockRow.append(copy, lockCheck);

      const f1 = el("div", "lmem-field");
      f1.append(el("label", "lmem-label", "Title"), titleIn);
      const f2 = el("div", "lmem-field");
      f2.append(el("label", "lmem-label", "Delta Summary"), sumIn);
      body.append(f1, f2, lockRow);

      const row = el("div", "lmem-toolbar");
      row.append(
        btn(
          "Save Chapter",
          () => {
            send({
              type: "edit_chapter",
              chatId: tl.chatId,
              chapterId: chapter.id,
              title: titleIn.value,
              deltaSummary: sumIn.value,
              locked: lockCheck.checked,
            });
            close();
          },
          "primary",
        ),
        btn("Cancel", close, "quiet"),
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
      const lockCheck = el("input");
      lockCheck.type = "checkbox";
      lockCheck.checked = arc.locked;
      const lockRow = el("label", "lmem-toggle");
      const copy = el("div", "lmem-toggle-copy");
      copy.append(el("strong", undefined, "Lock Arc"), el("span", undefined, "Keep this arc fixed across rebuilds."));
      lockRow.append(copy, lockCheck);

      const f1 = el("div", "lmem-field");
      f1.append(el("label", "lmem-label", "Title"), titleIn);
      const f2 = el("div", "lmem-field");
      f2.append(el("label", "lmem-label", "Arc Summary"), sumIn);
      body.append(f1, f2, lockRow);

      const row = el("div", "lmem-toolbar");
      row.append(
        btn(
          "Save Arc",
          () => {
            send({
              type: "edit_arc",
              chatId: tl.chatId,
              arcId: arc.id,
              title: titleIn.value,
              summary: sumIn.value,
              locked: lockCheck.checked,
            });
            close();
          },
          "primary",
        ),
        btn("Cancel", close, "quiet"),
      );
      body.append(row);
    });
  }

  function renderHeader(): HTMLElement {
    const header = el("div", "lmem-header");
    const mark = el("div", "lmem-mark");
    mark.innerHTML = LEDGER_ICON;

    const copy = el("div");
    const row = el("div", "lmem-title-row");
    row.append(el("span", "lmem-eyebrow", "LumiMemory"));
    const tl = state?.timeline;
    if (state?.busy.working) {
      row.append(pill("Working", "accent"));
    } else if (tl?.health === "ready") {
      row.append(pill("Ready", "good"));
    } else if (tl?.health === "paused") {
      row.append(pill("Paused", "warn"));
    } else if (tl?.health === "waiting") {
      row.append(pill(`${tl.pendingMessageCount} Pending`, "warn"));
    } else if (tl?.health === "error") {
      row.append(pill("Error", "danger"));
    } else {
      row.append(pill("Inactive"));
    }
    copy.append(row);
    copy.append(
      el(
        "div",
        "lmem-subtitle",
        state?.busy.phase ?? (tl?.active ? `Rev ${tl.revision} · Cache-Native Chronicle` : "Event-Sourced Memory Engine"),
      ),
    );

    const actions = el("div", "lmem-actions");
    if (tl?.active) {
      actions.append(
        btn(tl.paused ? "Resume" : "Pause", () => send({ type: "pause", chatId: tl.chatId, paused: !tl.paused }), "quiet", true),
        btn("Sync", () => send({ type: "sync_now", chatId: tl.chatId }), "primary", true),
      );
    } else {
      actions.append(btn("Refresh", syncContext, "quiet", true));
    }

    header.append(mark, copy, actions);
    return header;
  }

  function renderActivationHero(): HTMLElement {
    const hero = el("div", "lmem-hero");
    hero.append(
      el("h2", undefined, "Activate LumiMemory on This Chat"),
      el(
        "p",
        undefined,
        "Non-destructive, splice-in-place delta chapters & arcs in the cached prefix, paired with an event-sourced late-tail ledger for facts, threads, verbatim anchors, and epistemic secrets.",
      ),
    );

    const chips = el("div", "lmem-chip-row");
    for (const label of [
      "Two-Zone KV Cache",
      "Event-Sourced Reducer",
      "Verbatim Anchors",
      "Epistemic Secrets",
      "Hash-Pinned Forks",
    ]) {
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

    if (state?.activeChatId) {
      hero.append(
        btn(
          "Activate on This Chat",
          () => {
            if (state?.activeChatId) send({ type: "activate", chatId: state.activeChatId });
          },
          "primary",
        ),
      );
    } else {
      hero.append(el("div", "lmem-hint", "Open any chat to activate LumiMemory."));
    }
    return hero;
  }

  function renderChronicleView(): HTMLElement {
    const view = el("div", "lmem-form");
    const tl = state?.timeline;
    if (!tl) return view;

    // KPI Grid
    const activeAnchors = Object.values(tl.reduced.anchors).filter((a) => a.status === "active");
    const openThreads = Object.values(tl.reduced.threads).filter((t) => t.status === "open");
    const lastTurn = tl.cache.lastTurn;

    const kpis = el("div", "lmem-kpi-grid");
    const makeKpi = (label: string, value: string, sub: string) => {
      const box = el("div", "lmem-kpi");
      box.append(el("div", "lmem-kpi-label", label), el("div", "lmem-kpi-val", value), el("div", "lmem-kpi-sub", sub));
      return box;
    };
    kpis.append(
      makeKpi("KV Cache Hit", tl.cache.totalTurns > 1 ? pct(tl.cache.hitRate) : "—", `${tl.cache.cacheHits}/${Math.max(0, tl.cache.totalTurns - 1)} turns`),
      makeKpi("Compression", lastTurn ? pct(lastTurn.compressionRatio) : "—", lastTurn ? `${lastTurn.compiledChronicleTokens + lastTurn.dynamicRecallTokens}t` : "No turns yet"),
      makeKpi("Anchors", String(activeAnchors.length), `${openThreads.length} open threads`),
      makeKpi("Pending", String(tl.pendingMessageCount), `${(tl.volumes ?? []).length}V · ${tl.arcs.length}A · ${tl.chapters.length}C`),
    );
    view.append(kpis);

    // Active Scene Card
    const sceneCard = el("div", "lmem-card");
    const sceneHead = el("div", "lmem-card-head");
    sceneHead.append(el("span", "lmem-section-title", "Active Scene"), btn("Edit Scene", openSceneModal, "quiet", true));
    sceneCard.append(sceneHead);
    const sc = tl.reduced.scene;
    if (sc.location || sc.timeCue || sc.presentCast.length > 0 || sc.mood) {
      const meta = el("div", "lmem-item-meta");
      if (sc.location) meta.append(pill(`📍 ${sc.location}`));
      if (sc.timeCue) meta.append(pill(`🕒 ${sc.timeCue}`));
      if (sc.mood) meta.append(pill(sc.mood, "accent"));
      sceneCard.append(meta);
      if (sc.presentCast.length > 0) {
        sceneCard.append(el("div", "lmem-item-body", `Present: ${sc.presentCast.join(", ")}`));
      }
    } else {
      sceneCard.append(el("div", "lmem-hint", "Scene updates automatically as messages are analyzed, or click Edit Scene."));
    }
    view.append(sceneCard);

    // Verbatim Anchors Card
    const anchorCard = el("div", "lmem-card");
    const anchorHead = el("div", "lmem-card-head");
    anchorHead.append(
      el("span", "lmem-section-title", `Verbatim Anchors (${activeAnchors.length})`),
      btn("+ Anchor", () => openItemModal("anchor"), "quiet", true),
    );
    anchorCard.append(anchorHead);
    if (activeAnchors.length === 0) {
      anchorCard.append(el("div", "lmem-empty", "No active verbatim anchors yet. Exact vows, nicknames, injuries, and items are preserved untouched across Arc rollups."));
    } else {
      for (const anchor of activeAnchors) {
        const box = el("div", "lmem-item");
        const head = el("div", "lmem-item-head");
        const left = el("div", "lmem-item-meta");
        left.append(pill(anchor.kind, "accent"));
        if (anchor.pinned) left.append(pill("Pinned", "good"));
        if (anchor.entities.length > 0) left.append(el("span", undefined, anchor.entities.join(", ")));

        const right = el("div", "lmem-actions");
        right.append(
          btn(anchor.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "anchor", itemId: anchor.id, field: "pinned" }), "quiet", true),
          btn("Resolve", () => send({ type: "set_item_status", chatId: tl.chatId, itemKind: "anchor", itemId: anchor.id, status: "resolved" }), "quiet", true),
          btn("Edit", () => openItemModal("anchor", anchor as unknown as Record<string, unknown>, anchor.id), "quiet", true),
        );
        head.append(left, right);
        box.append(head, el("div", "lmem-quote", `"${anchor.quote}"`));
        if (anchor.note) box.append(el("div", "lmem-hint", anchor.note));
        anchorCard.append(box);
      }
    }
    view.append(anchorCard);

    // Chronicle Arcs & Chapters Card
    const chronCard = el("div", "lmem-card");
    const chronHead = el("div", "lmem-card-head");
    chronHead.append(el("span", "lmem-section-title", "Chronicle (Zone A — Cached Prefix)"));
    const chronBtns = el("div", "lmem-actions");
    chronBtns.append(
      btn("Seal Chapter", () => send({ type: "seal_chapter_now", chatId: tl.chatId }), "default", true),
      btn("Consolidate Arc", () => send({ type: "consolidate_arc_now", chatId: tl.chatId }), "default", true),
    );
    chronHead.append(chronBtns);
    chronCard.append(chronHead);

    const openChapters = tl.chapters.filter((c) => !c.consolidatedIntoArcId).sort((a, b) => a.number - b.number);
    const arcs = tl.arcs.filter((a) => !a.consolidatedIntoVolumeId).sort((a, b) => a.number - b.number);
    const volumes = [...(tl.volumes ?? [])].sort((a, b) => a.number - b.number);

    if (volumes.length === 0 && arcs.length === 0 && openChapters.length === 0) {
      chronCard.append(el("div", "lmem-empty", "No chapters sealed yet. Chapters auto-seal on scene boundaries once enough turns accumulate behind the verbatim tail."));
    }

    for (const vol of volumes) {
      const box = el("div", "lmem-item");
      const head = el("div", "lmem-item-head");
      head.append(el("div", "lmem-item-title", `Volume ${vol.number}: ${vol.title}`));
      const meta = el("div", "lmem-item-meta");
      meta.append(
        pill(`${vol.arcIds.length} arcs`, "accent"),
        pill(`${vol.rawTokens}t → ${vol.compressedTokens}t`, "good"),
      );
      if (vol.preservedAnchorIds.length > 0) meta.append(pill(`${vol.preservedAnchorIds.length} anchors kept`));
      box.append(head, meta, el("div", "lmem-item-body", vol.summary));
      chronCard.append(box);
    }

    for (const arc of arcs) {
      const box = el("div", "lmem-item");
      const head = el("div", "lmem-item-head");
      head.append(el("div", "lmem-item-title", `Arc ${arc.number}: ${arc.title}`));
      const acts = el("div", "lmem-actions");
      acts.append(
        btn("Edit", () => openArcModal(arc), "quiet", true),
        btn("Unpack", () => send({ type: "delete_arc", chatId: tl.chatId, arcId: arc.id }), "danger", true),
      );
      head.append(acts);
      const meta = el("div", "lmem-item-meta");
      meta.append(
        pill(`${arc.chapterIds.length} chapters`, "accent"),
        pill(`${arc.rawTokens}t → ${arc.compressedTokens}t`, "good"),
      );
      if (arc.preservedAnchorIds.length > 0) meta.append(pill(`${arc.preservedAnchorIds.length} anchors kept`));
      if (arc.locked) meta.append(pill("Locked", "warn"));
      box.append(head, meta, el("div", "lmem-item-body", arc.summary));
      chronCard.append(box);
    }

    for (const chap of openChapters) {
      const box = el("div", "lmem-item");
      const head = el("div", "lmem-item-head");
      head.append(el("div", "lmem-item-title", `Chapter ${chap.number}: ${chap.title}`));
      const acts = el("div", "lmem-actions");
      acts.append(
        btn("Edit", () => openChapterModal(chap), "quiet", true),
        btn("Delete", () => send({ type: "delete_chapter", chatId: tl.chatId, chapterId: chap.id }), "danger", true),
      );
      head.append(acts);
      const meta = el("div", "lmem-item-meta");
      meta.append(
        pill(`msgs #${chap.startMessageIndex}–#${chap.endMessageIndex}`),
        pill(`${chap.rawTokens}t → ${chap.compressedTokens}t`, "good"),
        pill(chap.sealReason === "scene_shift" ? "Scene Break" : chap.sealReason),
      );
      if (chap.locked) meta.append(pill("Locked", "warn"));
      box.append(head, meta, el("div", "lmem-item-body", chap.deltaSummary));
      chronCard.append(box);
    }

    view.append(chronCard);
    return view;
  }

  function renderLedgerView(): HTMLElement {
    const view = el("div", "lmem-form");
    const tl = state?.timeline;
    if (!tl) return view;
    const r = tl.reduced;

    const sub = el("div", "lmem-subnav");
    const tabs: Array<{ id: LedgerSubTab; label: string }> = [
      { id: "facts", label: `Facts (${Object.values(r.facts).filter((f) => f.status === "active").length})` },
      { id: "threads", label: `Threads (${Object.values(r.threads).filter((t) => t.status === "open").length})` },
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
    const search = el("input", "lmem-input");
    search.style.flex = "1";
    search.placeholder = `Filter ${ledgerSubTab}…`;
    search.value = searchFilter;
    search.addEventListener("input", () => {
      searchFilter = search.value;
      render();
    });
    const addKind: ManualItemKind =
      ledgerSubTab === "facts" ? "fact" : ledgerSubTab === "threads" ? "thread" : ledgerSubTab === "secrets" ? "secret" : "relation";
    bar.append(
      search,
      btn(showResolved ? "Hide Closed" : "Show Closed", () => {
        showResolved = !showResolved;
        render();
      }, "quiet", true),
      btn(`+ Add`, () => openItemModal(addKind), "primary", true),
    );
    view.append(bar);

    const q = searchFilter.trim().toLocaleLowerCase();

    if (ledgerSubTab === "facts") {
      const items = Object.values(r.facts)
        .filter((f) => (showResolved || f.status === "active") && (!q || f.text.toLocaleLowerCase().includes(q) || f.entities.some((e) => e.toLocaleLowerCase().includes(q))))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) view.append(el("div", "lmem-empty", "No matching facts."));
      for (const f of items) {
        const box = el("div", "lmem-item");
        const head = el("div", "lmem-item-head");
        const meta = el("div", "lmem-item-meta");
        meta.append(pill(f.category, "accent"));
        if (f.status !== "active") meta.append(pill(f.status, "warn"));
        if (f.pinned) meta.append(pill("Pinned", "good"));
        if (f.locked) meta.append(pill("Locked"));
        if (f.evidence) meta.append(el("span", undefined, `msg #${f.evidence.messageIndex}`));

        const acts = el("div", "lmem-actions");
        acts.append(
          btn(f.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "fact", itemId: f.id, field: "pinned" }), "quiet", true),
          btn("Edit", () => openItemModal("fact", f as unknown as Record<string, unknown>, f.id), "quiet", true),
          btn("Delete", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "fact", itemId: f.id }), "danger", true),
        );
        head.append(meta, acts);
        box.append(head, el("div", "lmem-item-body", f.text));
        if (f.entities.length > 0) box.append(el("div", "lmem-hint", `Entities: ${f.entities.join(", ")}`));
        view.append(box);
      }
    } else if (ledgerSubTab === "threads") {
      const items = Object.values(r.threads)
        .filter((t) => (showResolved || t.status === "open") && (!q || t.title.toLocaleLowerCase().includes(q) || t.summary.toLocaleLowerCase().includes(q)))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) view.append(el("div", "lmem-empty", "No matching threads."));
      for (const t of items) {
        const box = el("div", "lmem-item");
        const head = el("div", "lmem-item-head");
        head.append(el("div", "lmem-item-title", t.title));
        const acts = el("div", "lmem-actions");
        acts.append(
          btn(t.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "thread", itemId: t.id, field: "pinned" }), "quiet", true),
          btn(t.status === "open" ? "Resolve" : "Reopen", () => send({ type: "set_item_status", chatId: tl.chatId, itemKind: "thread", itemId: t.id, status: t.status === "open" ? "resolved" : "open" }), "quiet", true),
          btn("Edit", () => openItemModal("thread", t as unknown as Record<string, unknown>, t.id), "quiet", true),
        );
        head.append(acts);
        const meta = el("div", "lmem-item-meta");
        meta.append(pill(t.urgency, t.urgency === "high" ? "danger" : t.urgency === "medium" ? "warn" : "default"));
        if (t.status !== "open") meta.append(pill(t.status, "good"));
        if (t.entities.length > 0) meta.append(el("span", undefined, t.entities.join(", ")));
        box.append(head, meta, el("div", "lmem-item-body", t.summary));
        view.append(box);
      }
    } else if (ledgerSubTab === "secrets") {
      const items = Object.values(r.secrets)
        .filter((s) => (showResolved || s.status === "active") && (!q || s.summary.toLocaleLowerCase().includes(q)))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) view.append(el("div", "lmem-empty", "No matching secrets. Secrets track who knows, who is unaware, and any false beliefs to prevent omniscient leakage."));
      for (const s of items) {
        const box = el("div", "lmem-item");
        const head = el("div", "lmem-item-head");
        const meta = el("div", "lmem-item-meta");
        meta.append(pill(s.status === "active" ? "Epistemic Guard" : s.status, s.status === "active" ? "accent" : "good"));
        if (s.pinned) meta.append(pill("Pinned", "warn"));
        const acts = el("div", "lmem-actions");
        acts.append(
          btn(s.status === "active" ? "Mark Revealed" : "Re-hide", () => send({ type: "set_item_status", chatId: tl.chatId, itemKind: "secret", itemId: s.id, status: s.status === "active" ? "revealed" : "active" }), "quiet", true),
          btn("Edit", () => openItemModal("secret", s as unknown as Record<string, unknown>, s.id), "quiet", true),
          btn("Delete", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "secret", itemId: s.id }), "danger", true),
        );
        head.append(meta, acts);
        box.append(head, el("div", "lmem-item-body", s.summary));

        const ep = el("div", "lmem-epistemic-box");
        const r1 = el("div", "lmem-epistemic-row");
        r1.append(el("strong", undefined, "Known by:"), document.createTextNode(s.knownBy.join(", ") || "—"));
        const r2 = el("div", "lmem-epistemic-row");
        r2.append(el("strong", undefined, "Hidden from:"), document.createTextNode(s.concealedFrom.join(", ") || "—"));
        ep.append(r1, r2);
        if (s.falseBeliefs.length > 0) {
          const r3 = el("div", "lmem-epistemic-row");
          r3.append(
            el("strong", undefined, "False beliefs:"),
            document.createTextNode(s.falseBeliefs.map((fb) => `${fb.actor} thinks "${fb.belief}"`).join("; ")),
          );
          ep.append(r3);
        }
        box.append(ep);
        view.append(box);
      }
    } else {
      const items = Object.values(r.relations)
        .filter((rel) => (showResolved || rel.status === "active") && (!q || `${rel.from} ${rel.to} ${rel.stance} ${rel.summary}`.toLocaleLowerCase().includes(q)))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) view.append(el("div", "lmem-empty", "No matching relations."));
      for (const rel of items) {
        const box = el("div", "lmem-item");
        const head = el("div", "lmem-item-head");
        head.append(el("div", "lmem-item-title", `${rel.from} → ${rel.to}`));
        const acts = el("div", "lmem-actions");
        acts.append(
          btn(rel.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "relation", itemId: rel.id, field: "pinned" }), "quiet", true),
          btn("Edit", () => openItemModal("relation", rel as unknown as Record<string, unknown>, rel.id), "quiet", true),
          btn("Delete", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "relation", itemId: rel.id }), "danger", true),
        );
        head.append(acts);
        box.append(head, pill(rel.stance, "accent"), el("div", "lmem-item-body", rel.summary));
        view.append(box);
      }
    }

    return view;
  }

  function renderPreviewView(): HTMLElement {
    const view = el("div", "lmem-form");
    const tl = state?.timeline;
    if (!tl) return view;

    const headRow = el("div", "lmem-card-head");
    headRow.append(
      el("span", "lmem-section-title", "Two-Zone Prompt & Cache Inspector"),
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
        true,
      ),
    );
    view.append(headRow);

    const p = previewData ?? state?.lastPreview ?? null;
    if (!p) {
      view.append(el("div", "lmem-empty", "Click 'Compute Live Preview' to inspect exact Zone A (Prefix-Cached) and Zone B (Late-Tail Dynamic) injection."));
      return view;
    }

    const summaryCard = el("div", "lmem-card");
    const meta = el("div", "lmem-item-meta");
    meta.append(
      pill(`Prefix Cacheable: ${pct(p.estimatedCacheRatio)}`, "good"),
      pill(`Compression: ${pct(p.compressionRatio)}`, "accent"),
      pill(`Placement: ${p.dynamicPlacement}`),
      pill(`Dynamic: ${p.dynamicTokens}t`),
      pill(`Omitted Secrets: ${p.recallDebug.omittedSecretCount}`, p.recallDebug.omittedSecretCount > 0 ? "good" : "default"),
    );
    summaryCard.append(meta);
    summaryCard.append(
      el("div", "lmem-hint", `Present Cast: ${p.recallDebug.presentCast.join(", ") || "(none detected)"} · Prefix Hash: ${p.prefixHash}`),
    );
    view.append(summaryCard);

    const zoneA = el("div", "lmem-card");
    zoneA.append(el("span", "lmem-section-title", `Zone A — Splice-in-Place Prefix (${p.splicedVolumes.length} Volumes, ${p.splicedArcs.length} Arcs, ${p.splicedChapters.length} Chapters)`));
    if (p.splicedVolumes.length === 0 && p.splicedArcs.length === 0 && p.splicedChapters.length === 0) {
      zoneA.append(el("div", "lmem-hint", "No sealed chapters, arcs, or volumes spliced yet; all chat messages pass verbatim."));
    } else {
      const text = [
        ...p.splicedVolumes.map((v) => `[Volume ${v.number}: ${v.title}] (${v.tokens}t)\n${v.summary}`),
        ...p.splicedArcs.map((a) => `[Arc ${a.number}: ${a.title}] (${a.tokens}t)\n${a.summary}`),
        ...p.splicedChapters.map((c) => `[Chapter ${c.number}: ${c.title}] (${c.tokens}t)\n${c.summary}`),
      ].join("\n\n");
      zoneA.append(el("pre", "lmem-code", text));
    }
    view.append(zoneA);

    const zoneB = el("div", "lmem-card");
    zoneB.append(el("span", "lmem-section-title", `Zone B — Dynamic Late-Tail Recall (${p.dynamicTokens}t)`));
    zoneB.append(el("pre", "lmem-code", p.dynamicBlock ?? "(Empty — no active facts, anchors, threads, relations, or eligible secrets yet.)"));
    view.append(zoneB);

    return view;
  }

  function renderDiagnosticsView(): HTMLElement {
    const view = el("div", "lmem-form");
    const tl = state?.timeline;
    if (!tl) return view;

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
      }),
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
      }),
      btn("Export to World Book", async () => {
        try {
          await request({ type: "export_worldbook", requestId: createReqId(), chatId: tl.chatId });
        } catch (err) {
          showNotice("error", err instanceof Error ? err.message : String(err));
        }
      }),
      btn("Rebuild Unlocked", () => send({ type: "rebuild", chatId: tl.chatId }), "danger"),
      btn("Deactivate", () => send({ type: "deactivate", chatId: tl.chatId }), "quiet"),
    );
    toolsCard.append(bar);

    // Update Policy
    const policyRow = el("div", "lmem-toolbar");
    policyRow.append(el("span", "lmem-label", "Auto-Update Mode:"));
    for (const mode of ["immediate", "lagged", "windowed", "manual"] as LedgerUpdateMode[]) {
      policyRow.append(
        btn(
          mode,
          () => send({ type: "set_update_policy", chatId: tl.chatId, mode, lagTurns: mode === "lagged" ? Math.max(1, tl.updateLagTurns || 2) : 0 }),
          tl.updateMode === mode ? "primary" : "quiet",
          true,
        ),
      );
    }
    toolsCard.append(policyRow);
    if (tl.updateMode === "windowed") {
      const s = state?.settings;
      if (s) {
        const triggerAt = s.verbatimTailMessages + s.maxChapterMessages;
        toolsCard.append(
          el(
            "div",
            "lmem-hint",
            `Windowed mode: waits until ${triggerAt} uncovered messages accumulate, then extracts & seals the oldest ${s.minChapterMessages === s.maxChapterMessages ? s.maxChapterMessages : `${s.minChapterMessages}–${s.maxChapterMessages}`} (keeping the newest ${s.verbatimTailMessages} untouched).`,
          ),
        );
      }
    }
    view.append(toolsCard);

    // KV Cache Turn Telemetry
    const cacheCard = el("div", "lmem-card");
    cacheCard.append(el("span", "lmem-section-title", `KV Cache Telemetry (${tl.cache.totalTurns} turns)`));
    if (tl.cache.recentTurns.length === 0) {
      cacheCard.append(el("div", "lmem-empty", "Generate messages in this chat to measure live KV prefix cache stability."));
    } else {
      for (const turn of [...tl.cache.recentTurns].reverse().slice(0, 8)) {
        const row = el("div", "lmem-item");
        const meta = el("div", "lmem-item-meta");
        meta.append(
          pill(turn.reason, turn.reason === "cache_hit" ? "good" : turn.reason === "chapter_sealed" || turn.reason === "arc_consolidated" ? "accent" : "warn"),
          el("span", undefined, `Cached prefix: ${pct(turn.cachedPrefixRatio)}`),
          el("span", undefined, `Compression: ${pct(turn.compressionRatio)}`),
          el("span", undefined, `${turn.splicedArcCount}A/${turn.splicedChapterCount}C`),
        );
        row.append(meta);
        cacheCard.append(row);
      }
    }
    view.append(cacheCard);

    // Sidecar Run Log
    const runsCard = el("div", "lmem-card");
    runsCard.append(el("span", "lmem-section-title", "Recent Sidecar Runs"));
    const runs = state?.recentRuns ?? [];
    if (runs.length === 0) {
      runsCard.append(el("div", "lmem-empty", "No sidecar LLM calls recorded yet."));
    } else {
      for (const run of runs.slice(0, 10)) {
        const item = el("div", "lmem-item");
        const meta = el("div", "lmem-item-meta");
        meta.append(
          pill(run.operation, run.ok ? "good" : "danger"),
          el("span", undefined, `${run.durationMs}ms`),
          el("span", undefined, run.structuredSource),
        );
        if (run.model) meta.append(el("span", undefined, run.model));
        if (run.inputTokens !== null) meta.append(el("span", undefined, `${run.inputTokens} in`));
        item.append(meta, el("div", "lmem-item-body", run.error ?? run.summary));
        runsCard.append(item);
      }
    }
    view.append(runsCard);
    return view;
  }

  function renderSettingsView(): HTMLElement {
    const view = el("div", "lmem-form");
    if (!state || !settingsDraft) return view;
    const draft = settingsDraft;

    const markDirty = () => {
      settingsDirty = true;
    };

    const card1 = el("div", "lmem-card");
    card1.append(el("span", "lmem-section-title", "Sidecar Model & Connection"));

    const connSel = el("select", "lmem-select");
    const inheritOpt = el("option", undefined, "Use Active / Chat Connection");
    inheritOpt.value = "";
    connSel.append(inheritOpt);
    for (const c of state.connections) {
      const opt = el("option", undefined, `${c.name} (${c.provider} · ${c.model})`);
      opt.value = c.id;
      if (draft.controllerConnectionId === c.id) opt.selected = true;
      connSel.append(opt);
    }
    connSel.addEventListener("change", () => {
      draft.controllerConnectionId = connSel.value || null;
      markDirty();
    });

    const modelIn = el("input", "lmem-input");
    modelIn.placeholder = "Leave blank to use connection default";
    modelIn.value = draft.controllerModel;
    modelIn.addEventListener("input", () => {
      draft.controllerModel = modelIn.value;
      markDirty();
    });

    const tempIn = el("input", "lmem-input");
    tempIn.type = "number";
    tempIn.step = "0.05";
    tempIn.min = "0";
    tempIn.max = "1.5";
    tempIn.value = String(draft.controllerTemperature);
    tempIn.addEventListener("input", () => {
      draft.controllerTemperature = Number(tempIn.value);
      markDirty();
    });

    const timeoutIn = el("input", "lmem-input");
    timeoutIn.type = "number";
    timeoutIn.min = "15";
    timeoutIn.max = "300";
    timeoutIn.value = String(draft.controllerTimeoutSeconds);
    timeoutIn.addEventListener("input", () => {
      draft.controllerTimeoutSeconds = Number(timeoutIn.value);
      markDirty();
    });

    const fConn = el("div", "lmem-field");
    fConn.append(el("label", "lmem-label", "Connection Profile"), connSel);
    const fModel = el("div", "lmem-field");
    fModel.append(el("label", "lmem-label", "Model Override"), modelIn);
    const row1 = el("div", "lmem-field-row");
    const fTemp = el("div", "lmem-field");
    fTemp.append(el("label", "lmem-label", "Temperature"), tempIn);
    const fTo = el("div", "lmem-field");
    fTo.append(el("label", "lmem-label", "Timeout (s)"), timeoutIn);
    row1.append(fTemp, fTo);

    const makeToggle = (label: string, desc: string, checked: boolean, onChange: (val: boolean) => void) => {
      const lbl = el("label", "lmem-toggle");
      const copy = el("div", "lmem-toggle-copy");
      copy.append(el("strong", undefined, label), el("span", undefined, desc));
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = checked;
      cb.addEventListener("change", () => {
        onChange(cb.checked);
        markDirty();
      });
      lbl.append(copy, cb);
      return lbl;
    };

    card1.append(
      fConn,
      fModel,
      row1,
      makeToggle("Disable Sidecar Reasoning", "Sends reasoning: off for fast, cheap extraction calls.", draft.disableControllerReasoning, (v) => {
        draft.disableControllerReasoning = v;
      }),
    );

    const testRow = el("div", "lmem-toolbar");
    testRow.append(
      btn("Test Sidecar Connection", async () => {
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
      }),
    );
    if (testResult) {
      testRow.append(pill(testResult.ok ? "OK" : "Failed", testResult.ok ? "good" : "danger"), el("span", "lmem-hint", testResult.message));
    }
    card1.append(testRow);
    view.append(card1);

    // Compression & Cache Settings
    const card2 = el("div", "lmem-card");
    card2.append(el("span", "lmem-section-title", "Chronicle & Cache Tuning"));

    const numField = (label: string, val: number, min: number, max: number, onSet: (n: number) => void) => {
      const f = el("div", "lmem-field");
      const inp = el("input", "lmem-input");
      inp.type = "number";
      inp.min = String(min);
      inp.max = String(max);
      inp.value = String(val);
      inp.addEventListener("input", () => {
        onSet(Number(inp.value));
        markDirty();
      });
      f.append(el("label", "lmem-label", label), inp);
      return f;
    };

    const windowPreview = el("div", "lmem-hint");
    const refreshWindowPreview = () => {
      const minC = Math.max(4, Math.round(draft.minChapterMessages || 4));
      const maxC = Math.max(minC, Math.round(draft.maxChapterMessages || minC));
      const tail = Math.max(2, Math.round(draft.verbatimTailMessages || 2));
      const batchLabel = minC === maxC ? `${maxC}` : `${minC}–${maxC}`;
      windowPreview.textContent = `Seals oldest ${batchLabel} msgs once ${tail + maxC} uncovered msgs accumulate (keeps newest ${tail} verbatim).`;
    };
    refreshWindowPreview();

    const g1 = el("div", "lmem-field-row");
    g1.append(
      numField("Verbatim Tail (msgs)", draft.verbatimTailMessages, 2, 80, (n) => {
        draft.verbatimTailMessages = n;
        refreshWindowPreview();
      }),
      numField("Late-Tail Depth K", draft.lateTailDepth, 1, 10, (n) => (draft.lateTailDepth = n)),
    );
    const g2 = el("div", "lmem-field-row");
    g2.append(
      numField("Min Chapter (msgs)", draft.minChapterMessages, 4, 80, (n) => {
        draft.minChapterMessages = n;
        refreshWindowPreview();
      }),
      numField("Max Chapter (msgs)", draft.maxChapterMessages, 4, 120, (n) => {
        draft.maxChapterMessages = n;
        refreshWindowPreview();
      }),
    );
    const g3 = el("div", "lmem-field-row");
    g3.append(
      numField("Chapters per Arc", draft.chaptersPerArc, 2, 16, (n) => (draft.chaptersPerArc = n)),
      numField("Arcs per Volume", draft.arcsPerVolume, 2, 12, (n) => (draft.arcsPerVolume = n)),
    );
    const g4 = el("div", "lmem-field-row");
    const roleSel = el("select", "lmem-select");
    for (const [val, label] of [
      ["system", "system (default)"],
      ["assistant", "assistant (Anthropic-safe)"],
      ["user", "user"],
    ] as const) {
      const opt = el("option", undefined, label);
      opt.value = val;
      if (draft.chronicleRole === val) opt.selected = true;
      roleSel.append(opt);
    }
    roleSel.addEventListener("change", () => {
      draft.chronicleRole = roleSel.value as LumiMemorySettings["chronicleRole"];
      markDirty();
    });
    const fRole = el("div", "lmem-field");
    fRole.append(el("label", "lmem-label", "Spliced Chronicle Role"), roleSel);
    g4.append(
      numField("Dynamic Token Budget", draft.dynamicTokenBudget, 300, 8000, (n) => (draft.dynamicTokenBudget = n)),
      fRole,
    );

    const placeSel = el("select", "lmem-select");
    for (const [val, label] of [
      ["late_tail", "Late Tail (Best KV Cache Hit Rate)"],
      ["before_verbatim", "Before Verbatim History"],
      ["system_top", "Top of System Prompt"],
    ] as const) {
      const opt = el("option", undefined, label);
      opt.value = val;
      if (draft.injectionPlacement === val) opt.selected = true;
      placeSel.append(opt);
    }
    placeSel.addEventListener("change", () => {
      draft.injectionPlacement = placeSel.value as LumiMemorySettings["injectionPlacement"];
      markDirty();
    });
    const fPlace = el("div", "lmem-field");
    fPlace.append(el("label", "lmem-label", "Dynamic Ledger Placement"), placeSel);

    card2.append(
      fPlace,
      g1,
      g2,
      windowPreview,
      g3,
      g4,
      makeToggle("Seal on Scene Shifts", "Seal early at detected scene breaks inside Min–Max. Turn off for exact fixed-size chapters.", draft.sealOnSceneShifts, (v) => {
        draft.sealOnSceneShifts = v;
      }),
      makeToggle("Strict Epistemic Isolation", "Omit active secrets when no knower is present in the scene.", draft.epistemicStrictMode, (v) => {
        draft.epistemicStrictMode = v;
      }),
      makeToggle("Semantic Embedding Boost", "Use Lumiverse embeddings (if granted) to retrieve long-range callbacks.", draft.embeddingsEnabled, (v) => {
        draft.embeddingsEnabled = v;
      }),
      makeToggle("LumiState / LumiMind Interop", "Share scene cast and open threads over lumi_state.v1.", draft.lumiStateInterop, (v) => {
        draft.lumiStateInterop = v;
      }),
      makeToggle("Auto-Seal Chapters", "Automatically seal chapters at scene boundaries behind verbatim tail.", draft.autoSealChapters, (v) => {
        draft.autoSealChapters = v;
      }),
      makeToggle("Auto-Consolidate Arcs", "Merge oldest chapters into an Arc while keeping active anchors verbatim.", draft.autoConsolidateArcs, (v) => {
        draft.autoConsolidateArcs = v;
      }),
      makeToggle("Auto-Consolidate Volumes", "Merge oldest arcs into a Volume for 1,000+ turn campaigns.", draft.autoConsolidateVolumes, (v) => {
        draft.autoConsolidateVolumes = v;
      }),
    );
    view.append(card2);

    const saveRow = el("div", "lmem-toolbar");
    saveRow.append(
      btn(
        "Save Settings",
        async () => {
          try {
            const res = await request<Extract<BackendToFrontend, { type: "settings_saved" }>>({
              type: "save_settings",
              requestId: createReqId(),
              chatId: state?.activeChatId ?? null,
              patch: draft,
            });
            settingsDraft = { ...res.settings };
            settingsDirty = false;
            render();
          } catch (err) {
            showNotice("error", err instanceof Error ? err.message : String(err));
          }
        },
        "primary",
      ),
    );
    view.append(saveRow);
    return view;
  }

  function render(): void {
    root.innerHTML = "";
    root.append(renderHeader());

    if (notice) {
      const box = el("div", `lmem-notice lmem-notice-${notice.tone}`);
      box.append(el("span", "lmem-notice-dot"), el("span", undefined, notice.message));
      root.append(box);
    }

    if (state?.timeline?.error) {
      const errBox = el("div", "lmem-notice lmem-notice-error");
      errBox.append(el("span", "lmem-notice-dot"), el("span", undefined, state.timeline.error));
      root.append(errBox);
    }

    const tl = state?.timeline;
    if (!tl || !tl.active) {
      if (activeTab === "settings") {
        const nav = el("div", "lmem-toolbar");
        nav.append(btn("← Back", () => { activeTab = "chronicle"; render(); }, "quiet", true));
        root.append(nav, renderSettingsView());
      } else {
        root.append(renderActivationHero());
        const foot = el("div", "lmem-toolbar");
        foot.style.justifyContent = "center";
        foot.append(btn("Configure Sidecar Settings", () => { activeTab = "settings"; render(); }, "quiet", true));
        root.append(foot);
      }
      return;
    }

    const nav = el("div", "lmem-nav");
    const navItems: Array<{ id: MainTab; label: string }> = [
      { id: "chronicle", label: "Chronicle" },
      { id: "ledger", label: "Ledger" },
      { id: "preview", label: "Preview" },
      { id: "diagnostics", label: "Health" },
      { id: "settings", label: "Settings" },
    ];
    for (const item of navItems) {
      const b = el("button", activeTab === item.id ? "lmem-nav-btn active" : "lmem-nav-btn", item.label);
      b.type = "button";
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
      }
      state = msg.state;
      if (!settingsDraft || !settingsDirty) {
        settingsDraft = { ...msg.state.settings };
        settingsDirty = false;
      }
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
