// src/engine.ts
function cleanAnchorQuote(raw) {
  let s = raw.trim();
  while (s.length >= 2) {
    const first = s[0];
    const last = s[s.length - 1];
    const isPair = first === '"' && last === '"' || first === "\u201C" && last === "\u201D" || first === "'" && last === "'";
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
      if (s.startsWith('""') && s.endsWith('""') || s.startsWith("\u201C\u201C") && s.endsWith("\u201D\u201D")) {
        s = s.slice(1, -1).trim();
        continue;
      }
      break;
    }
    s = inner;
  }
  return s;
}
function formatAnchorQuote(raw) {
  const cleaned = cleanAnchorQuote(raw);
  if (!cleaned) return "";
  const alreadyQuoted = cleaned.startsWith('"') && cleaned.endsWith('"') || cleaned.startsWith("\u201C") && cleaned.endsWith("\u201D");
  return alreadyQuoted ? cleaned : `"${cleaned}"`;
}

// src/ui/guide.ts
var LUMI_MEMORY_GUIDE = {
  title: "LumiMemory Guide",
  markdown: [
    "# LumiMemory Guide",
    "",
    "**LumiMemory** is a cache-native, event-sourced long-term memory and chronicle engine for Lumiverse.",
    "",
    "It compresses older chat turns into **Chapters -> Arcs -> Volumes** spliced directly into the cached prompt prefix (**Zone A**), while injecting scene-scoped **Facts, Open Threads, Relations, Verbatim Anchors, and Epistemic Secrets** near the end of the prompt (**Zone B**) with zero blocking LLM calls during generation.",
    "",
    "## Guide Topics",
    "- [Chronicle, Chapters, Arcs & Volumes](chronicle.md): Scene-boundary sealing, delta compression, 3-tier rollups, host-clipped history handling, and Verbatim Anchors.",
    "- [Event-Sourced Ledger & Epistemic Secrets](ledger.md): Deterministic state reduction, centrality-based recall, secret isolation, and swipe/fork provenance.",
    "- [Two-Zone KV Cache & Prompt Layout](cache-and-prompts.md): How Zone A + Zone B preserve prefix KV caches, Prompt Breakdown attribution, role selection, and LumiCache interop.",
    "- [Sidecar Setup, Schedule & Portability](settings-and-interop.md): Sidecar models, direct Trigger/Summarize windowing, Decision models, semantic embeddings, and JSON/World Book export.",
    "- [Troubleshooting & FAQ](troubleshooting.md): Permissions, clearing errors, adaptive thinking models, secret visibility, and safe rebuilds.",
    "",
    "## The Five Tabs",
    "- **Chronicle:** Slim unsummarized window progress strip, your **Volumes / Arcs / Chapters** timeline front and center with one-click seal, roll-up, edit, and lock controls, and a collapsed 1-line **Active Scene** drawer.",
    "- **Ledger:** Searchable, editable **Facts**, **Threads**, **Anchors**, **Secrets** (with Known By / Hidden From / False Beliefs), and **Relations**, with pin/lock toggles and source message provenance.",
    "- **Preview:** Live **Two-Zone Prompt & Cache Inspector** showing the visual Two-Zone bar, exact Zone A spliced blocks, exact Zone B dynamic recall text, prefix cacheability, omitted-secret counts, and recall scoring breakdown.",
    "- **Health:** Active schedule summary, **Portability & Maintenance** (JSON Export/Import, **Export World Book**, **Rebuild Unlocked**, **Deactivate**), **Host Permissions**, **KV Cache Telemetry**, and **Recent Sidecar Runs**.",
    "- **Settings:** Sidecar connection/model, **Minimize Sidecar Thinking**, unified **Schedule & Chapter Window** (`Trigger at` / `Summarize oldest` + presets + inline **Use Decision model**), **Memory Behavior**, and collapsible **Advanced Tuning**."
  ].join("\n"),
  pages: [
    {
      path: "chronicle.md",
      title: "Chronicle, Chapters, Arcs & Volumes",
      markdown: [
        "# Chronicle, Chapters, Arcs & Volumes",
        "",
        "LumiMemory replaces older chat turns in the outgoing prompt without deleting or mutating your original chat messages.",
        "",
        "## Three-Tier Compression",
        "1. **Chapters:** Once unsummarized messages reach **Trigger at**, the oldest **Summarize oldest** messages are compressed into a dense **narrative-delta** summary while the newest messages stay word-for-word. Each chapter sees prior chronicle context so it never wastes tokens restating established lore.",
        "2. **Arcs:** Once enough sealed chapters accumulate (**Chapters per Arc**, default: 5), the oldest batch consolidates into one compact Arc.",
        "3. **Volumes:** For marathon 1,000+ turn campaigns, once enough Arcs accumulate (**Arcs per Volume**, default: 4), the oldest Arcs roll up into a Volume.",
        "",
        "## Scene-Boundary Sealing",
        "When **Seal early at scene breaks** is enabled, LumiMemory watches for `scene_shift` boundaries (location changes, time skips, or cast changes) between **Earliest scene-break size** and **Summarize oldest**, sealing cleanly right before the new scene starts. Turn **Seal early at scene breaks** off if you prefer strict fixed-size windows (such as exact `40 / 20`).",
        "",
        "## Immutable Verbatim Anchors",
        "Summarization naturally flattens exact phrasing over multiple rollups. **Verbatim Anchors** (`vow`, `nickname`, `injury`, `item`, `hook`, `quote`) are stored outside chapter/arc prose and pass through **Chapter -> Arc -> Volume** consolidation completely untouched until explicitly resolved.",
        "",
        "## Host-Clipped History Protection",
        "Even on small context windows where Lumiverse clips older messages out of the assembled history, LumiMemory orders every active Volume, Arc, and Chapter by its original message index range and flushes all earlier chronicle blocks chronologically right before the first surviving turn.",
        "",
        "[Back to overview](index.md)"
      ].join("\n")
    },
    {
      path: "ledger.md",
      title: "Event-Sourced Ledger & Epistemic Secrets",
      markdown: [
        "# Event-Sourced Ledger & Epistemic Secrets",
        "",
        "Instead of asking an LLM to repeatedly rewrite mutable prose pages (which causes telephone-game drift), LumiMemory stores an **append-only log of typed events** and computes current state deterministically via `state = reduce(events, manualOverrides)`.",
        "",
        "## Reconciliation Protocol",
        "Every background extraction pass compares new messages against your current reduced ledger and emits only structured deltas:",
        "- `add_fact`, `supersede_fact`, `retract_fact`: Outdated facts are superseded cleanly rather than accumulating contradictions.",
        "- `open_thread`, `update_thread`, `resolve_thread`, `abandon_thread`: Tracks active plot hooks and promises with urgency levels.",
        "- `set_secret`, `reveal_secret`: Updates exactly who learned a secret and clears their false belief automatically.",
        "- `set_relation`: Tracks directional stances and trajectory summaries between characters.",
        "- `add_anchor`, `resolve_anchor`, `scene_shift`: Captures verbatim details and scene boundaries.",
        "",
        "## Epistemic Secret Isolation",
        "Each secret tracks **Known By**, **Concealed From**, and **False Beliefs**.",
        "- When **Only inject secrets when a knower is present** is enabled, any unpinned secret whose knowers are **absent** from the current scene is **omitted completely** from the prompt (check `Omitted Secrets` in the **Preview** tab).",
        "- When at least one knower is present, the secret is injected with explicit epistemic boundary tags so characters who do not know it will not metagame on it.",
        "",
        "## Centrality-Based Recall (No Chekhov's-Gun Eviction)",
        "Dynamic recall ranks items by **pinned status**, **present-cast entity overlap**, **open-thread/anchor graph centrality**, **lexical relevance**, and optional **semantic embeddings**. A dormant 150-turn-old plot hook is never evicted just because it has not been edited recently.",
        "",
        "## Swipes, Edits, Deletions & Forks",
        "Every event and chapter is pinned to originating message IDs and content fingerprints. Swiping, editing, or deleting a message automatically prunes only invalidated downstream events and unlocked chapters, leaving zero ghost facts. Forking a chat automatically clones and remaps inherited events, chapters, arcs, and volumes into the new branch.",
        "",
        "[Back to overview](index.md)"
      ].join("\n")
    },
    {
      path: "cache-and-prompts.md",
      title: "Two-Zone KV Cache & Prompt Layout",
      markdown: [
        "# Two-Zone KV Cache & Prompt Layout",
        "",
        "Prefix KV caches (Anthropic, OpenAI, Gemini, llama.cpp) reuse computation from token 0 up to the **first changed token**. Injecting changing memory summaries at the top of the prompt busts the entire cache every turn.",
        "",
        "## How Two-Zone Compilation Solves This",
        "- **Zone A (Cache-Stable Prefix):** Sealed Volumes, Arcs, and Chapters replace covered messages in place with deterministic, byte-identical text. Because Zone A never changes between normal turns, your entire system prompt + character card + chronicle + older verbatim turns stay **100% KV-cached**.",
        "- **Zone B (Dynamic Late-Tail Recall):** The compact `<lumi_memory_context>` block is inserted right before the last **K** verbatim turns (**Messages after memory block**, default: `2`). Because it sits near the end of the prompt, Zone B can update dynamically every turn with scene-scoped facts, threads, anchors, and epistemic secrets while keeping ~85-95% of your prompt prefix cached.",
        "",
        "## Chronicle Message Role",
        "Under **Settings -> Advanced Tuning -> Chronicle message role**, choose `system` (default), `assistant` (recommended for Anthropic or providers that dislike mid-conversation system turns), or `user`.",
        "",
        "## Prompt Breakdown & LumiCache Interop",
        "- Every spliced Volume, Arc, Chapter, and the **Active Story Memory** block registers its exact index in Lumiverse's native **Prompt Breakdown**.",
        "- Whenever LumiMemory seals a chapter or consolidates an arc/volume, it publishes `cache_epoch.<chatId>` on Spindle's shared RPC pool so **LumiCache** recognizes planned window rollups cleanly.",
        "",
        "[Back to overview](index.md)"
      ].join("\n")
    },
    {
      path: "settings-and-interop.md",
      title: "Sidecar Setup, Schedule & Portability",
      markdown: [
        "# Sidecar Setup, Schedule & Portability",
        "",
        "## Choosing a Sidecar Model",
        "- LumiMemory runs **zero blocking LLM calls** during your main reply. Extraction, sealing, and consolidation run asynchronously after a reply finishes.",
        "- Select a fast, cheap, JSON-reliable connection under **Settings -> Connection Profile** (or leave blank to follow the chat's active connection).",
        '- Leave **Minimize Sidecar Thinking** enabled. It turns thinking off when supported, and automatically uses low-effort adaptive thinking (`effort: "low"`) on models that require it (such as Claude).',
        "- Click **Test Sidecar** to verify structured JSON responses before running on long chats.",
        "",
        "## Schedule & Chapter Window (Settings Tab)",
        "- Pick a quick preset (`40 / 20 Window`, `24 / 16 Scene-Aware`, `30 / 20 Marathon`, `16 / 10 Tight`) or set **Trigger at (messages)** and **Summarize oldest (messages)** directly.",
        "- **Window Only:** Zero sidecar calls until your **Trigger at** count fills (for example, `Trigger at = 40` and `Summarize oldest = 20` waits for 40 unsummarized messages, summarizes the oldest 20, and leaves the newest 20 untouched).",
        "- **Every Reply:** Extracts facts after every completed reply.",
        "- **Delay N Turns:** Waits a configurable number of turns behind the latest reply so you can swipe freely before extraction runs.",
        "- **Manual Only:** Runs only when you click **Sync**.",
        "",
        "## Decision Model & Optional Features",
        "- **Use Decision model (`decisions-v1`):** Attached directly inside **Schedule & Chapter Window** whenever **Seal early at scene breaks** or a per-turn schedule is active. Pairs with a fast System-1 Decision connection (such as Jev / Mercury Decide) to detect clean scene breaks in ~50ms (even in **Window Only** mode) and skip full sidecar extraction on pure filler turns.",
        "- **Semantic memory search:** Uses Lumiverse's `spindle.embeddings` API (when permission is granted) to embed active facts, threads, anchors, and secrets for long-range callback recall.",
        "- **JSON Archives & World Book Export:** Export or import full timelines (or sequel checkpoints for a new chat) under **Health**, or click **Export World Book** to snapshot your Volumes, Arcs, Chapters, and Anchors into a standard Lumiverse lorebook.",
        "",
        "[Back to overview](index.md)"
      ].join("\n")
    },
    {
      path: "troubleshooting.md",
      title: "Troubleshooting & FAQ",
      markdown: [
        "# Troubleshooting & FAQ",
        "",
        "## Nothing is extracting or sealing",
        "- Verify **LumiMemory** is **Activated** on the current chat and not **Paused**.",
        "- Check **Settings -> Extensions -> LumiMemory** to ensure `generation`, `interceptor`, and `chat_mutation` are granted.",
        "- Run **Test Sidecar** in **Settings** and inspect **Recent Sidecar Runs** in the **Health** tab.",
        "",
        "## Clearing an error banner",
        "- Click the `x` button on the right side of any error banner below the header to clear it immediately.",
        "",
        "## A secret isn't showing up in Preview",
        "- That is usually **Only inject secrets when a knower is present** working as intended. Check **Omitted Secrets** and **Present Cast** in **Preview**.",
        "- Make sure at least one character in the secret's **Known By** list is present in the scene, or pin the secret if you intentionally want it forced into context.",
        "",
        "## My manual edit got overwritten",
        "- Manual edits made through the UI automatically set `locked: true` so background passes cannot overwrite them.",
        "- For Chapters and Arcs, open **Edit** and check **Lock Chapter / Lock Arc** to protect them from rebuilds.",
        "",
        "## Rebuilding cleanly",
        "- Use **Health -> Rebuild Unlocked** to re-extract events and unlocked chapters from scratch while keeping all locked chapters, arcs, volumes, and manual overrides intact.",
        "",
        "[Back to overview](index.md)"
      ].join("\n")
    }
  ]
};

// src/ui/styles.ts
var LUMI_MEMORY_CSS = `
.lmem-root {
  --lmem-text: var(--lumiverse-text, #ececf2);
  --lmem-muted: var(--lumiverse-text-muted, #a3a5b4);
  --lmem-dim: var(--lumiverse-text-dim, #747788);
  --lmem-bg: var(--lumiverse-bg-deep, #111219);
  --lmem-panel: var(--lumiverse-bg-elevated, #191a23);
  --lmem-raised: var(--lumiverse-bg-hover, #22242f);
  --lmem-fill: var(--lumiverse-fill-subtle, rgba(255,255,255,.045));
  --lmem-fill-hover: var(--lumiverse-fill-hover, rgba(255,255,255,.075));
  --lmem-line: var(--lumiverse-border, rgba(255,255,255,.1));
  --lmem-line-hover: var(--lumiverse-border-hover, rgba(255,255,255,.18));
  --lmem-accent: var(--lumiverse-primary, #8b7cf6);
  --lmem-accent-hover: var(--lumiverse-primary-hover, #9b8eff);
  --lmem-accent-soft: var(--lumiverse-primary-light, rgba(139,124,246,.18));
  --lmem-accent-muted: var(--lumiverse-primary-muted, rgba(139,124,246,.1));
  --lmem-accent-fg: var(--lumiverse-primary-contrast, #fff);
  --lmem-success: var(--lumiverse-success, #69c79f);
  --lmem-warning: var(--lumiverse-warning, #e1a75c);
  --lmem-danger: var(--lumiverse-danger, #e17078);
  --lmem-radius-sm: var(--lumiverse-radius-sm, 6px);
  --lmem-radius: var(--lumiverse-radius-md, 9px);
  --lmem-radius-lg: var(--lumiverse-radius-lg, 13px);
  --lmem-radius-xl: var(--lumiverse-radius-xl, 18px);
  --lmem-transition: var(--lumiverse-transition-fast, 150ms ease);
  color: var(--lmem-text);
  font-family: var(--lumiverse-font-family, inherit);
  font-size: 13px;
  line-height: 1.48;
}

.lmem-root *, .lmem-root *::before, .lmem-root *::after { box-sizing: border-box; }
.lmem-root h1, .lmem-root h2, .lmem-root h3, .lmem-root p { margin: 0; }
.lmem-root :where(button, input, select, textarea) { font: inherit; }
.lmem-root :where(button) { color: inherit; }
.lmem-icon > svg, .lmem-mark > svg, .lmem-hero-emblem > svg { display: block; width: 100%; height: 100%; }

.lmem-drawer {
  container-type: inline-size;
  min-height: 100%;
  padding: 15px 14px 30px;
  display: flex;
  flex-direction: column;
  gap: 13px;
  background:
    radial-gradient(circle at 100% 0, color-mix(in srgb, var(--lmem-accent) 9%, transparent), transparent 34%),
    transparent;
}

/* Header */
.lmem-header {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
}
.lmem-mark {
  width: 38px;
  height: 38px;
  padding: 8px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 36%, var(--lmem-line));
  border-radius: 12px;
  color: var(--lmem-accent);
  background: linear-gradient(145deg, var(--lmem-accent-soft), var(--lmem-fill));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 8px 24px rgba(0,0,0,.16);
}
.lmem-brand-copy { min-width: 0; }
.lmem-title-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.lmem-eyebrow {
  color: var(--lmem-accent);
  font-size: 10px;
  font-weight: 750;
  letter-spacing: .13em;
  text-transform: uppercase;
}
.lmem-subtitle {
  color: var(--lmem-muted);
  font-size: 11px;
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lmem-tool-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--lmem-line);
  border-radius: 10px;
  background: var(--lmem-fill);
}

/* Icons & Icon Buttons */
.lmem-icon { width: 15px; height: 15px; display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; }
.lmem-icon-sm { width: 13px; height: 13px; }
.lmem-icon-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  padding: 6px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--lmem-muted);
  background: transparent;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-icon-btn:hover:not(:disabled) { color: var(--lmem-text); background: var(--lmem-fill-hover); border-color: var(--lmem-line); }
.lmem-icon-btn.active { color: var(--lmem-accent); background: var(--lmem-accent-muted); border-color: color-mix(in srgb, var(--lmem-accent) 28%, var(--lmem-line)); }
.lmem-icon-btn.good { color: var(--lmem-success); }
.lmem-icon-btn.danger:hover:not(:disabled) { color: var(--lmem-danger); background: color-mix(in srgb, var(--lmem-danger) 10%, transparent); border-color: color-mix(in srgb, var(--lmem-danger) 28%, var(--lmem-line)); }
.lmem-icon-btn.primary { color: var(--lmem-accent-fg); background: var(--lmem-accent); border-color: var(--lmem-accent); }
.lmem-icon-btn.primary:hover:not(:disabled) { background: var(--lmem-accent-hover); border-color: var(--lmem-accent-hover); }
.lmem-icon-btn:disabled { opacity: .38; cursor: not-allowed; }
.lmem-icon-btn-xs { width: 24px; height: 24px; padding: 5px; border-radius: 6px; }

.lmem-root :is(.lmem-icon-btn, .lmem-nav-btn, .lmem-btn, .lmem-subnav-btn, .lmem-preset-chip):focus-visible {
  outline: 2px solid var(--lmem-accent);
  outline-offset: 2px;
}

/* Pills & Badges */
.lmem-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--lmem-line);
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 9.5px;
  font-weight: 700;
  white-space: nowrap;
}
.lmem-scene-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: flex-start;
  min-width: 0;
}
.lmem-scene-pill {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 3px 9px;
  border-radius: 10px;
  border: 1px solid var(--lmem-line);
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.38;
  white-space: normal;
  overflow-wrap: anywhere;
}
.lmem-pill-good { color: var(--lmem-success); border-color: color-mix(in srgb, var(--lmem-success) 35%, var(--lmem-line)); background: color-mix(in srgb, var(--lmem-success) 10%, transparent); }
.lmem-pill-accent { color: var(--lmem-accent); border-color: color-mix(in srgb, var(--lmem-accent) 36%, var(--lmem-line)); background: var(--lmem-accent-muted); }
.lmem-pill-warn { color: var(--lmem-warning); border-color: color-mix(in srgb, var(--lmem-warning) 35%, var(--lmem-line)); background: color-mix(in srgb, var(--lmem-warning) 10%, transparent); }
.lmem-pill-danger { color: var(--lmem-danger); border-color: color-mix(in srgb, var(--lmem-danger) 35%, var(--lmem-line)); background: color-mix(in srgb, var(--lmem-danger) 10%, transparent); }

.lmem-mini-badge {
  padding: 1px 5px;
  border: 1px solid var(--lmem-line);
  border-radius: 5px;
  background: var(--lmem-panel);
  color: var(--lmem-dim);
  font-size: 8.5px;
  font-weight: 750;
  text-transform: uppercase;
  letter-spacing: .04em;
}
.lmem-mini-badge.accent { color: var(--lmem-accent); border-color: color-mix(in srgb, var(--lmem-accent) 30%, var(--lmem-line)); }
.lmem-mini-badge.good { color: var(--lmem-success); border-color: color-mix(in srgb, var(--lmem-success) 30%, var(--lmem-line)); }
.lmem-mini-badge.warn { color: var(--lmem-warning); border-color: color-mix(in srgb, var(--lmem-warning) 30%, var(--lmem-line)); }
.lmem-mini-badge.danger { color: var(--lmem-danger); border-color: color-mix(in srgb, var(--lmem-danger) 30%, var(--lmem-line)); }

/* Buttons */
.lmem-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 31px;
  padding: 6px 11px;
  border: 1px solid var(--lmem-line);
  border-radius: 8px;
  background: var(--lmem-panel);
  color: var(--lmem-text);
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
  white-space: nowrap;
}
.lmem-btn:hover:not(:disabled) { border-color: var(--lmem-line-hover); background: var(--lmem-raised); transform: translateY(-1px); }
.lmem-btn:disabled { opacity: .45; cursor: not-allowed; }
.lmem-btn-primary { color: var(--lmem-accent-fg); background: var(--lmem-accent); border-color: var(--lmem-accent); box-shadow: 0 2px 10px color-mix(in srgb, var(--lmem-accent) 22%, transparent); }
.lmem-btn-primary:hover:not(:disabled) { background: var(--lmem-accent-hover); border-color: var(--lmem-accent-hover); }
.lmem-btn-danger { color: var(--lmem-danger); background: color-mix(in srgb, var(--lmem-danger) 8%, var(--lmem-panel)); border-color: color-mix(in srgb, var(--lmem-danger) 28%, var(--lmem-line)); }
.lmem-btn-quiet { min-height: 26px; padding: 4px 8px; border-color: transparent; background: transparent; color: var(--lmem-muted); }
.lmem-btn-quiet:hover:not(:disabled) { color: var(--lmem-text); background: var(--lmem-fill-hover); border-color: var(--lmem-line); transform: none; }
.lmem-btn-sm { min-height: 25px; padding: 3px 8px; font-size: 10.5px; }

/* Navigation */
.lmem-nav {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--lmem-line);
  border-radius: 10px;
  background: var(--lmem-fill);
}
.lmem-nav-btn {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 0;
  min-height: 34px;
  border: 0;
  border-radius: 7px;
  padding: 6px 4px;
  background: transparent;
  color: var(--lmem-muted);
  font-size: 10.5px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-nav-btn:hover { color: var(--lmem-text); background: var(--lmem-fill-hover); }
.lmem-nav-btn.active {
  color: var(--lmem-accent);
  background: var(--lmem-raised);
  box-shadow: 0 1px 4px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.04);
}
.lmem-nav-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@container (max-width: 390px) {
  .lmem-nav-btn { flex-direction: column; gap: 2px; padding: 6px 2px; font-size: 9px; }
}

/* Status & Notices */
.lmem-notice {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 8px;
  padding: 9px 10px;
  border-radius: var(--lmem-radius);
  border: 1px solid var(--lmem-line);
  background: var(--lmem-panel);
  color: var(--lmem-muted);
  font-size: 11px;
}
.lmem-notice-text { min-width: 0; overflow-wrap: anywhere; }
.lmem-subpanel {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 10px 11px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
}
.lmem-notice-dot { width: 7px; height: 7px; margin-top: 5px; border-radius: 50%; flex: 0 0 auto; background: var(--lmem-accent); box-shadow: 0 0 0 3px var(--lmem-accent-muted); }
.lmem-notice-success .lmem-notice-dot { background: var(--lmem-success); box-shadow: 0 0 0 3px color-mix(in srgb, var(--lmem-success) 14%, transparent); }
.lmem-notice-warning .lmem-notice-dot { background: var(--lmem-warning); box-shadow: 0 0 0 3px color-mix(in srgb, var(--lmem-warning) 14%, transparent); }
.lmem-notice-error .lmem-notice-dot { background: var(--lmem-danger); box-shadow: 0 0 0 3px color-mix(in srgb, var(--lmem-danger) 14%, transparent); }

.lmem-live-banner {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 9px;
  align-items: center;
  padding: 9px 11px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 32%, var(--lmem-line));
  border-radius: var(--lmem-radius);
  background: linear-gradient(120deg, var(--lmem-accent-muted), var(--lmem-panel));
}
.lmem-pulse {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--lmem-accent);
  box-shadow: 0 0 0 0 var(--lmem-accent-soft);
  animation: lmem-pulse 1.7s ease-out infinite;
}
@keyframes lmem-pulse {
  70% { box-shadow: 0 0 0 7px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
}
@keyframes lmem-spin { to { transform: rotate(360deg); } }

/* Activation Hero */
.lmem-hero {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 26px 18px;
  margin-top: 4px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 26%, var(--lmem-line));
  border-radius: var(--lmem-radius-xl);
  background: linear-gradient(150deg, color-mix(in srgb, var(--lmem-accent) 10%, var(--lmem-panel)), var(--lmem-panel));
}
.lmem-hero::after {
  content: "";
  position: absolute;
  width: 190px;
  height: 190px;
  border-radius: 50%;
  right: -90px;
  top: -100px;
  background: var(--lmem-accent);
  filter: blur(75px);
  opacity: .11;
  pointer-events: none;
}
.lmem-hero-visual {
  position: relative;
  width: 84px;
  height: 84px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--lmem-accent);
}
.lmem-hero-emblem { width: 32px; height: 32px; z-index: 1; }
.lmem-hero-ring {
  position: absolute;
  inset: 4px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 34%, transparent);
  border-radius: 50%;
}
.lmem-hero-ring.inner {
  inset: 16px;
  border-style: dashed;
  animation: lmem-spin 16s linear infinite;
}
.lmem-hero h2 { font-size: 19px; line-height: 1.2; letter-spacing: -.015em; }
.lmem-hero p { font-size: 12px; color: var(--lmem-muted); max-width: 380px; }
.lmem-chip-row { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; }

/* View & Cards */
.lmem-view { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.lmem-card {
  min-width: 0;
  padding: 12px 13px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius-lg);
  background: var(--lmem-panel);
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.lmem-card-accent {
  background: linear-gradient(135deg, color-mix(in srgb, var(--lmem-accent) 6%, var(--lmem-panel)), var(--lmem-panel));
  border-color: color-mix(in srgb, var(--lmem-accent) 24%, var(--lmem-line));
}
.lmem-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.lmem-section-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  font-weight: 750;
  letter-spacing: .09em;
  text-transform: uppercase;
  color: var(--lmem-muted);
}

/* KPI Grid */
.lmem-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}
@container (max-width: 360px) {
  .lmem-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.lmem-kpi {
  padding: 9px 10px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: linear-gradient(160deg, var(--lmem-panel), var(--lmem-fill));
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.lmem-kpi-label { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--lmem-dim); }
.lmem-kpi-val { font-size: 17px; font-weight: 780; font-variant-numeric: tabular-nums; line-height: 1.15; }
.lmem-kpi-val.good { color: var(--lmem-success); }
.lmem-kpi-val.accent { color: var(--lmem-accent); }
.lmem-kpi-sub { font-size: 9px; color: var(--lmem-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lmem-meter {
  height: 4px;
  border-radius: 999px;
  background: var(--lmem-fill-hover);
  overflow: hidden;
  margin-top: 2px;
}
.lmem-meter-fill { height: 100%; border-radius: 999px; background: var(--lmem-accent); transition: width 220ms ease; }
.lmem-meter-fill.good { background: var(--lmem-success); }

/* Scene Cast Pills */
.lmem-cast-rail { display: flex; flex-wrap: wrap; gap: 5px; }
.lmem-cast-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 3px 8px 3px 4px;
  border: 1px solid var(--lmem-line);
  border-radius: 999px;
  background: var(--lmem-fill);
  font-size: 11px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.lmem-cast-avatar {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--lmem-accent-soft);
  color: var(--lmem-accent);
  font-size: 8.5px;
  font-weight: 800;
}

/* Chronicle Timeline Spine & Collapsible Entries */
.lmem-timeline {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-left: 14px;
}
.lmem-timeline::before {
  content: "";
  position: absolute;
  left: 4px;
  top: 14px;
  bottom: 14px;
  width: 1.5px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--lmem-accent) 45%, var(--lmem-line)), var(--lmem-line));
}
.lmem-chron-entry {
  position: relative;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
  overflow: hidden;
  transition: border-color var(--lmem-transition);
}
.lmem-chron-entry[open] { border-color: var(--lmem-line-hover); background: color-mix(in srgb, var(--lmem-panel) 75%, var(--lmem-fill)); }
.lmem-chron-entry::before {
  content: "";
  position: absolute;
  left: -13.5px;
  top: 15px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 2px solid var(--lmem-panel);
  background: var(--lmem-muted);
}
.lmem-chron-entry.tier-volume::before { background: var(--lmem-warning); box-shadow: 0 0 0 2px color-mix(in srgb, var(--lmem-warning) 28%, transparent); }
.lmem-chron-entry.tier-arc::before { background: var(--lmem-accent); box-shadow: 0 0 0 2px var(--lmem-accent-muted); }
.lmem-chron-entry.tier-chapter::before { background: var(--lmem-success); }

.lmem-chron-summary {
  list-style: none;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
  padding: 9px 10px;
  cursor: pointer;
  user-select: none;
}
.lmem-chron-summary::-webkit-details-marker { display: none; }
.lmem-chron-summary:hover { background: var(--lmem-fill-hover); }
.lmem-chron-chevron { transition: transform var(--lmem-transition); color: var(--lmem-dim); }
.lmem-chron-entry[open] .lmem-chron-chevron { transform: rotate(180deg); }
.lmem-chron-body {
  padding: 0 11px 11px;
  border-top: 1px solid var(--lmem-line);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.lmem-chron-text { padding-top: 8px; font-size: 12px; line-height: 1.55; white-space: pre-wrap; word-break: break-word; }

/* Ledger Items */
.lmem-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  padding: 10px 11px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
  transition: border-color var(--lmem-transition);
}
.lmem-item:hover { border-color: var(--lmem-line-hover); }
.lmem-item.pinned { border-left: 2.5px solid var(--lmem-accent); }
.lmem-item.locked { background: linear-gradient(95deg, var(--lmem-accent-muted), var(--lmem-fill) 32%); }
.lmem-item-main { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.lmem-item-title { font-size: 12.5px; font-weight: 700; }
.lmem-item-body { font-size: 12px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
.lmem-item-meta { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; font-size: 10px; color: var(--lmem-dim); }
.lmem-item-rail { display: flex; flex-direction: column; gap: 2px; align-items: center; }

.lmem-quote {
  padding: 7px 10px;
  border-left: 2.5px solid var(--lmem-accent);
  background: var(--lmem-panel);
  border-radius: 0 var(--lmem-radius-sm) var(--lmem-radius-sm) 0;
  font-style: italic;
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.lmem-epistemic-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 7px 9px;
  border-radius: var(--lmem-radius-sm);
  background: var(--lmem-panel);
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 22%, var(--lmem-line));
  font-size: 11px;
}
.lmem-epistemic-row { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
.lmem-epistemic-dot { width: 6px; height: 6px; border-radius: 50%; flex: 0 0 auto; align-self: center; }
.lmem-epistemic-dot.known { background: var(--lmem-success); }
.lmem-epistemic-dot.hidden { background: var(--lmem-warning); }
.lmem-epistemic-dot.false { background: var(--lmem-accent); }
.lmem-epistemic-label { font-size: 9.5px; font-weight: 750; text-transform: uppercase; letter-spacing: .04em; color: var(--lmem-muted); }

/* Compact Window Progress Strip & Scene Footer */
.lmem-strip {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px;
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-panel);
  min-width: 0;
}
.lmem-strip-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.lmem-strip-count {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--lmem-text);
  font-variant-numeric: tabular-nums;
}
.lmem-scene-summary-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}
.lmem-scene-preview {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: var(--lmem-dim);
}

/* Search & Subnav */
.lmem-subnav {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--lmem-line);
  border-radius: 9px;
  background: var(--lmem-fill);
}
.lmem-subnav-btn {
  appearance: none;
  flex: 1 1 auto;
  padding: 5px 7px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--lmem-muted);
  font-size: 10px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
  text-align: center;
  white-space: nowrap;
}
.lmem-subnav-btn:hover { color: var(--lmem-text); background: var(--lmem-fill-hover); }
.lmem-subnav-btn.active { color: var(--lmem-accent); background: var(--lmem-raised); box-shadow: 0 1px 3px rgba(0,0,0,.15); }

.lmem-search-wrap {
  position: relative;
  flex: 1;
  min-width: 120px;
}
.lmem-search-wrap > .lmem-icon {
  position: absolute;
  left: 9px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--lmem-dim);
  pointer-events: none;
}
.lmem-search-wrap > .lmem-input { padding-left: 29px; }

/* Visual Two-Zone Cache Bar */
.lmem-zone-bar {
  display: flex;
  height: 10px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--lmem-fill-hover);
  border: 1px solid var(--lmem-line);
}
.lmem-zone-seg { height: 100%; transition: width 250ms ease; }
.lmem-zone-seg.prefix { background: linear-gradient(90deg, var(--lmem-success), color-mix(in srgb, var(--lmem-success) 75%, var(--lmem-accent))); }
.lmem-zone-seg.dynamic { background: var(--lmem-accent); }
.lmem-zone-seg.tail { background: var(--lmem-dim); opacity: .55; }
.lmem-zone-legend { display: flex; flex-wrap: wrap; gap: 10px; font-size: 10px; color: var(--lmem-muted); }
.lmem-legend-item { display: inline-flex; align-items: center; gap: 5px; }
.lmem-legend-swatch { width: 8px; height: 8px; border-radius: 3px; }

.lmem-code {
  padding: 10px 11px;
  border-radius: var(--lmem-radius);
  border: 1px solid var(--lmem-line);
  background: var(--lmem-bg);
  color: var(--lmem-muted);
  font-family: var(--lumiverse-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 260px;
  overflow-y: auto;
  user-select: text;
}

/* Preset Chips & Mode Selector */
.lmem-preset-row { display: flex; flex-wrap: wrap; gap: 5px; }
.lmem-preset-chip {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border: 1px solid var(--lmem-line);
  border-radius: 999px;
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 10.5px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-preset-chip:hover { color: var(--lmem-text); border-color: color-mix(in srgb, var(--lmem-accent) 45%, var(--lmem-line)); background: var(--lmem-accent-muted); }

.lmem-mode-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
@container (max-width: 340px) {
  .lmem-mode-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.lmem-mode-btn {
  appearance: none;
  padding: 7px 6px;
  border: 1px solid var(--lmem-line);
  border-radius: 8px;
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 11px;
  font-weight: 650;
  text-transform: capitalize;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-mode-btn:hover { color: var(--lmem-text); border-color: var(--lmem-line-hover); }
.lmem-mode-btn.active {
  color: var(--lmem-accent);
  border-color: color-mix(in srgb, var(--lmem-accent) 45%, var(--lmem-line));
  background: var(--lmem-accent-muted);
}

/* Capability Matrix */
.lmem-cap-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
.lmem-cap {
  display: grid;
  grid-template-columns: 7px minmax(0, 1fr) auto;
  gap: 6px;
  align-items: center;
  padding: 5px 8px;
  border-radius: 7px;
  background: var(--lmem-fill);
  font-size: 10px;
}
.lmem-cap-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--lmem-danger); }
.lmem-cap.granted .lmem-cap-dot { background: var(--lmem-success); }
.lmem-cap strong { font-size: 9px; color: var(--lmem-dim); text-transform: uppercase; }

/* Forms, Controls & Switches */
.lmem-form { display: flex; flex-direction: column; gap: 10px; }
.lmem-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.lmem-field-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
@container (max-width: 340px) {
  .lmem-field-row { grid-template-columns: 1fr; }
}
.lmem-label { font-size: 10px; font-weight: 700; letter-spacing: .04em; color: var(--lmem-muted); }
.lmem-hint { font-size: 10.5px; color: var(--lmem-dim); line-height: 1.45; }
.lmem-control-slot { width: 100%; min-width: 0; }

.lmem-input, .lmem-select, .lmem-textarea {
  appearance: none;
  width: 100%;
  border-radius: 8px;
  border: 1px solid var(--lmem-line);
  background: var(--lmem-fill);
  color: var(--lmem-text);
  font-size: 12px;
  outline: none;
  transition: border-color var(--lmem-transition), background var(--lmem-transition), box-shadow var(--lmem-transition);
}
.lmem-input, .lmem-select { min-height: 33px; padding: 6px 9px; }
.lmem-textarea { padding: 8px 9px; line-height: 1.5; resize: vertical; }
.lmem-input:hover, .lmem-select:hover, .lmem-textarea:hover { border-color: var(--lmem-line-hover); }
.lmem-input:focus, .lmem-select:focus, .lmem-textarea:focus {
  border-color: var(--lmem-accent);
  background: var(--lmem-panel);
  box-shadow: 0 0 0 3px var(--lmem-accent-muted);
}
.lmem-select option { background: var(--lmem-panel); color: var(--lmem-text); }

.lmem-switch-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  padding: 8px 0;
  border-top: 1px solid var(--lmem-line);
}
.lmem-switch-row:first-of-type { border-top: 0; padding-top: 2px; }
.lmem-switch-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.lmem-switch-copy strong { font-size: 11.5px; font-weight: 650; }
.lmem-switch-copy span { font-size: 10px; color: var(--lmem-muted); line-height: 1.4; }

/* Custom toggle fallback when host mountSwitch is unavailable */
.lmem-fallback-toggle { position: relative; display: inline-flex; cursor: pointer; }
.lmem-fallback-toggle input { position: absolute; opacity: 0; pointer-events: none; }
.lmem-fallback-track {
  position: relative;
  width: 34px;
  height: 19px;
  border: 1px solid var(--lmem-line-hover);
  border-radius: 999px;
  background: var(--lmem-fill);
  transition: all var(--lmem-transition);
}
.lmem-fallback-track::after {
  content: "";
  position: absolute;
  width: 13px;
  height: 13px;
  left: 2px;
  top: 2px;
  border-radius: 50%;
  background: var(--lmem-muted);
  transition: all var(--lmem-transition);
}
.lmem-fallback-toggle input:checked + .lmem-fallback-track { border-color: var(--lmem-accent); background: var(--lmem-accent); }
.lmem-fallback-toggle input:checked + .lmem-fallback-track::after { left: 17px; background: var(--lmem-accent-fg); }

.lmem-empty {
  padding: 16px 12px;
  border: 1px dashed var(--lmem-line);
  border-radius: var(--lmem-radius);
  background: var(--lmem-fill);
  color: var(--lmem-dim);
  text-align: center;
  font-size: 11px;
  line-height: 1.5;
}

.lmem-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.lmem-provenance { font-size: 10px; color: var(--lmem-dim); }
.lmem-provenance summary { cursor: pointer; user-select: none; }
.lmem-provenance blockquote {
  margin: 4px 0 0;
  padding: 5px 8px;
  border-left: 2px solid var(--lmem-line-hover);
  color: var(--lmem-muted);
  font-size: 10.5px;
}

/* Interactive Window Cadence Diagram */
.lmem-window-viz {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 11px;
  border: 1px solid color-mix(in srgb, var(--lmem-accent) 26%, var(--lmem-line));
  border-radius: var(--lmem-radius);
  background: linear-gradient(135deg, color-mix(in srgb, var(--lmem-accent) 7%, var(--lmem-panel)), var(--lmem-fill));
}
.lmem-window-bar {
  display: flex;
  height: 24px;
  border-radius: 7px;
  overflow: hidden;
  border: 1px solid var(--lmem-line);
  font-size: 10px;
  font-weight: 700;
}
.lmem-window-seg {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: flex-grow 200ms ease;
}
.lmem-window-seg.seal {
  background: color-mix(in srgb, var(--lmem-accent) 28%, var(--lmem-panel));
  color: var(--lmem-text);
  border-right: 1px solid var(--lmem-line-hover);
}
.lmem-window-seg.keep {
  background: color-mix(in srgb, var(--lmem-success) 20%, var(--lmem-panel));
  color: var(--lmem-success);
}
.lmem-window-summary {
  font-size: 11px;
  color: var(--lmem-muted);
  line-height: 1.45;
}
.lmem-window-summary strong { color: var(--lmem-text); }

/* Collapsible Advanced Section */
.lmem-accordion {
  border: 1px solid var(--lmem-line);
  border-radius: var(--lmem-radius-lg);
  background: var(--lmem-panel);
  overflow: hidden;
}
.lmem-accordion-head {
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 13px;
  cursor: pointer;
  user-select: none;
}
.lmem-accordion-head::-webkit-details-marker { display: none; }
.lmem-accordion-head:hover { background: var(--lmem-fill-hover); }
.lmem-accordion[open] .lmem-chron-chevron { transform: rotate(180deg); }
.lmem-accordion-body {
  padding: 2px 13px 13px;
  border-top: 1px solid var(--lmem-line);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lmem-link-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border: 1px solid var(--lmem-line);
  border-radius: 999px;
  background: var(--lmem-fill);
  color: var(--lmem-muted);
  font-size: 10px;
  font-weight: 650;
  cursor: pointer;
  transition: all var(--lmem-transition);
}
.lmem-link-btn:hover { color: var(--lmem-accent); border-color: color-mix(in srgb, var(--lmem-accent) 40%, var(--lmem-line)); background: var(--lmem-accent-muted); }

@media (prefers-reduced-motion: reduce) {
  .lmem-root *, .lmem-root *::before, .lmem-root *::after {
    animation-duration: .01ms !important;
    transition-duration: .01ms !important;
  }
}
`;

// src/frontend.ts
var BRAND_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16"/><path d="M8.5 7.5h7"/><path d="M8.5 11.5h7"/><path d="M8.5 15.5h4.5"/></svg>`;
var ICONS = {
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
  close: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>`
};
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== void 0) node.textContent = text;
  return node;
}
function icon(name, small = false) {
  const span = el("span", small ? "lmem-icon lmem-icon-sm" : "lmem-icon");
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = ICONS[name] ?? "";
  return span;
}
function iconBtn(iconName, label, onClick, extraClass = "") {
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
function btn(label, onClick, variant = "default", options) {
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
function pill(text, tone = "default") {
  return el("span", tone === "default" ? "lmem-pill" : `lmem-pill lmem-pill-${tone}`, text);
}
function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
function safeActiveChat(ctx) {
  try {
    return ctx.getActiveChat();
  } catch {
    return { chatId: null, characterId: null };
  }
}
function pct(ratio) {
  return `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
}
function createReqId() {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
function splitCsv(raw) {
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}
function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
}
async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
function setup(ctx) {
  ctx.deferReady();
  const cleanups = [];
  cleanups.push(ctx.dom.addStyle(LUMI_MEMORY_CSS));
  const connectionsApi = ctx.connections;
  const drawer = ctx.ui.registerDrawerTab({
    id: "lumi-memory",
    title: "LumiMemory \u2014 Chronicle & Memory",
    shortName: "Memory",
    headerTitle: "LumiMemory",
    description: "Cache-native, event-sourced long-term memory, delta chapters, verbatim anchors, and epistemic secrets",
    keywords: ["memory", "ledger", "chronicle", "chapters", "arcs", "volumes", "secrets", "anchors", "cache"],
    guide: LUMI_MEMORY_GUIDE,
    iconSvg: BRAND_ICON
  });
  cleanups.push(() => drawer.destroy());
  const root = el("div", "lmem-root lmem-drawer");
  drawer.root.appendChild(root);
  cleanups.push(() => root.remove());
  let state = null;
  let activeTab = "chronicle";
  let ledgerSubTab = "facts";
  let searchFilter = "";
  let showResolved = false;
  let notice = null;
  let noticeTimer = null;
  let previewData = null;
  let settingsDraft = null;
  let saveStatus = "saved";
  let autoSaveTimer = null;
  let testResult = null;
  let decisionTestResult = null;
  let ledgerListHost = null;
  let advancedOpen = false;
  let sceneOpen = false;
  const openChronicleIds = /* @__PURE__ */ new Set();
  const mountedComponents = /* @__PURE__ */ new Set();
  let pendingMounts = [];
  const pendingRequests = /* @__PURE__ */ new Map();
  const openModals = /* @__PURE__ */ new Set();
  function destroyMountedComponents() {
    for (const handle of mountedComponents) {
      try {
        handle.destroy();
      } catch {
      }
    }
    mountedComponents.clear();
    pendingMounts = [];
  }
  function queueMount(factory, fallback) {
    pendingMounts.push(() => {
      try {
        const handle = factory();
        mountedComponents.add(handle);
      } catch {
        fallback();
      }
    });
  }
  function flushMounts() {
    const queue = pendingMounts;
    pendingMounts = [];
    for (const fn of queue) fn();
  }
  function activeConnectionId() {
    try {
      return connectionsApi?.getActive().activeProfileId ?? null;
    } catch {
      return null;
    }
  }
  function send(msg) {
    ctx.sendToBackend(msg);
  }
  function request(msg, timeoutMs = 45e3) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingRequests.delete(msg.requestId);
        reject(new Error("Request timed out."));
      }, timeoutMs);
      pendingRequests.set(msg.requestId, {
        resolve: (res) => resolve(res),
        reject,
        timer
      });
      send(msg);
    });
  }
  function showNotice(tone, message) {
    notice = { tone, message };
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      notice = null;
      render();
    }, 5500);
    render();
  }
  function updateBadge() {
    const tl = state?.timeline;
    if (!tl || !tl.active) {
      drawer.setBadge(null);
      return;
    }
    if (tl.health === "error") drawer.setBadge("!");
    else if (state?.busy.working) drawer.setBadge("\u2022\u2022\u2022");
    else if (tl.paused) drawer.setBadge("\u2161");
    else if (tl.pendingMessageCount > 0) drawer.setBadge(String(tl.pendingMessageCount));
    else drawer.setBadge(null);
  }
  function syncContext() {
    const active = safeActiveChat(ctx);
    send({
      type: "refresh",
      chatId: active.chatId,
      characterId: active.characterId,
      activeConnectionId: activeConnectionId()
    });
  }
  async function persistDraftSettings(showToast = false) {
    if (!settingsDraft) return;
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
    saveStatus = "saving";
    updateSavePill();
    try {
      const res = await request({
        type: "save_settings",
        requestId: createReqId(),
        chatId: state?.activeChatId ?? null,
        patch: { ...settingsDraft }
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
  let saveStatusNode = null;
  function updateSavePill() {
    if (!saveStatusNode) return;
    if (saveStatus === "saving") {
      saveStatusNode.className = "lmem-pill lmem-pill-accent";
      saveStatusNode.textContent = "Saving\u2026";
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
  function scheduleAutoSave() {
    saveStatus = "dirty";
    updateSavePill();
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      autoSaveTimer = null;
      void persistDraftSettings(false);
    }, 500);
  }
  function openModal(title, build) {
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
  function renderSwitchControl(label, desc, checked, onChange) {
    const row = el("div", "lmem-switch-row");
    const copy = el("div", "lmem-switch-copy");
    copy.append(el("strong", void 0, label), el("span", void 0, desc));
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
        fallback
      );
    } else {
      fallback();
    }
    row.append(copy, slot);
    return row;
  }
  function renderNumberField(label, value, min, max, step, integer, onChange, hint) {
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
        () => ctx.components.mountNumberStepper(slot, {
          value,
          min,
          max,
          step,
          integer,
          onChange: (next) => {
            if (next !== null && Number.isFinite(next)) onChange(next);
          }
        }),
        fallback
      );
    } else {
      fallback();
    }
    field.append(slot);
    if (hint) field.append(el("div", "lmem-hint", hint));
    return field;
  }
  function openSceneModal() {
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
      const wrap = (label, control, hint) => {
        const f = el("div", "lmem-field");
        f.append(el("label", "lmem-label", label), control);
        if (hint) f.append(el("div", "lmem-hint", hint));
        return f;
      };
      body.append(
        wrap("Location", locIn),
        wrap("Time / Date Cue", timeIn),
        wrap("Present Cast (comma-separated)", castIn, "Drives epistemic secret isolation and 1-hop entity recall."),
        wrap("Atmosphere / Mood", moodIn)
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
              mood: moodIn.value
            });
            close();
          },
          "primary",
          { icon: "check" }
        )
      );
      body.append(row);
    });
  }
  function openItemModal(kind, existing, itemId) {
    const tl = state?.timeline;
    if (!tl) return;
    const title = `${itemId ? "Edit" : "Add"} ${kind[0].toUpperCase()}${kind.slice(1)}`;
    openModal(title, (body, close) => {
      const wrap = (label, control, hint) => {
        const f = el("div", "lmem-field");
        f.append(el("label", "lmem-label", label), control);
        if (hint) f.append(el("div", "lmem-hint", hint));
        return f;
      };
      const fields = {};
      if (kind === "fact") {
        const textIn = el("textarea", "lmem-textarea");
        textIn.rows = 3;
        textIn.value = String(existing?.text ?? "");
        const catSel = el("select", "lmem-select");
        for (const c of ["world", "character", "event", "object", "location", "rule"]) {
          const opt = el("option", void 0, c);
          opt.value = c;
          if (existing?.category === c) opt.selected = true;
          catSel.append(opt);
        }
        const entIn = el("input", "lmem-input");
        entIn.value = Array.isArray(existing?.entities) ? existing.entities.join(", ") : "";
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
          const opt = el("option", void 0, u);
          opt.value = u;
          if ((existing?.urgency ?? "medium") === u) opt.selected = true;
          urgSel.append(opt);
        }
        const entIn = el("input", "lmem-input");
        entIn.value = Array.isArray(existing?.entities) ? existing.entities.join(", ") : "";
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
        knownIn.value = Array.isArray(existing?.knownBy) ? existing.knownBy.join(", ") : "";
        const hiddenIn = el("input", "lmem-input");
        hiddenIn.value = Array.isArray(existing?.concealedFrom) ? existing.concealedFrom.join(", ") : "";
        const fbIn = el("textarea", "lmem-textarea");
        fbIn.rows = 2;
        fbIn.placeholder = "Actor: What they falsely believe (one per line)";
        if (Array.isArray(existing?.falseBeliefs)) {
          fbIn.value = existing.falseBeliefs.map((fb) => `${fb.actor}: ${fb.belief}`).join("\n");
        }
        fields.summary = sumIn;
        fields.knownBy = knownIn;
        fields.concealedFrom = hiddenIn;
        fields.falseBeliefs = fbIn;
        body.append(
          wrap("Secret Summary", sumIn),
          wrap("Known By (comma-separated)", knownIn, "In strict epistemic mode, only injected when a knower is present."),
          wrap("Concealed From (comma-separated)", hiddenIn),
          wrap("False Beliefs (Actor: Belief per line)", fbIn)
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
          const opt = el("option", void 0, k);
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
        entIn.value = Array.isArray(existing?.entities) ? existing.entities.join(", ") : "";
        fields.kind = kindSel;
        fields.quote = quoteIn;
        fields.note = noteIn;
        fields.entities = entIn;
        body.append(
          wrap("Anchor Type", kindSel),
          wrap("Exact Verbatim Detail / Quote", quoteIn, "Preserved verbatim across Chapter \u2192 Arc \u2192 Volume rollups."),
          wrap("Context Note", noteIn),
          wrap("Entities (comma-separated)", entIn)
        );
      }
      const row = el("div", "lmem-toolbar");
      row.style.justifyContent = "flex-end";
      row.append(
        btn("Cancel", close, "quiet"),
        btn(
          "Save",
          () => {
            const data = { locked: true };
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
              data.falseBeliefs = fields.falseBeliefs.value.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
                const idx = line.indexOf(":");
                if (idx < 1) return null;
                return { actor: line.slice(0, idx).trim(), belief: line.slice(idx + 1).trim() };
              }).filter(Boolean);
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
          { icon: "check" }
        )
      );
      body.append(row);
    });
  }
  function openChapterModal(chapter) {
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
      copy.append(el("strong", void 0, "Lock Chapter"), el("span", void 0, "Protects this chapter from automatic pruning or rebuilds."));
      const toggle = el("span", "lmem-fallback-toggle");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = locked;
      cb.addEventListener("change", () => locked = cb.checked);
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
              locked
            });
            close();
          },
          "primary",
          { icon: "check" }
        )
      );
      body.append(row);
    });
  }
  function openArcModal(arc) {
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
      copy.append(el("strong", void 0, "Lock Arc"), el("span", void 0, "Keep this arc fixed across rebuilds."));
      const toggle = el("span", "lmem-fallback-toggle");
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = locked;
      cb.addEventListener("change", () => locked = cb.checked);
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
              locked
            });
            close();
          },
          "primary",
          { icon: "check" }
        )
      );
      body.append(row);
    });
  }
  function renderHeader() {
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
        tl?.active ? `Rev ${tl.revision} \xB7 ${tl.updateMode} \xB7 ${(tl.volumes ?? []).length}V ${tl.arcs.length}A ${tl.chapters.length}C` : "Cache-native event-sourced memory"
      )
    );
    const actions = el("div", "lmem-tool-group");
    if (tl?.active) {
      actions.append(
        iconBtn(
          tl.paused ? "play" : "pause",
          tl.paused ? "Resume LumiMemory" : "Pause LumiMemory",
          () => send({ type: "pause", chatId: tl.chatId, paused: !tl.paused }),
          tl.paused ? "active" : ""
        ),
        iconBtn("sync", "Sync & reconcile now", () => send({ type: "sync_now", chatId: tl.chatId }), "primary")
      );
    } else {
      actions.append(iconBtn("sync", "Refresh state", syncContext));
    }
    header.append(mark, copy, actions);
    return header;
  }
  function renderActivationHero() {
    const hero = el("section", "lmem-hero");
    const visual = el("div", "lmem-hero-visual");
    const emblem = el("div", "lmem-hero-emblem");
    emblem.innerHTML = BRAND_ICON;
    visual.append(el("span", "lmem-hero-ring"), el("span", "lmem-hero-ring inner"), emblem);
    hero.append(
      visual,
      el("h2", void 0, "Activate LumiMemory"),
      el(
        "p",
        void 0,
        "Non-destructive, cache-native memory: splice immutable Chapters, Arcs & Volumes in the prefix while injecting scene-scoped facts, verbatim anchors, and epistemic secrets at the late tail."
      )
    );
    const chips = el("div", "lmem-chip-row");
    for (const label of ["Two-Zone KV Cache", "Event-Sourced", "Verbatim Anchors", "Epistemic Secrets", "Swipe & Fork Safe"]) {
      chips.append(pill(label, "accent"));
    }
    hero.append(chips);
    const perms = state?.permissions;
    const missing = [];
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
          { icon: "spark" }
        )
      );
    } else {
      hero.append(el("div", "lmem-hint", "Open any chat to activate LumiMemory."));
    }
    ctaRow.append(btn("Configure Sidecar", () => {
      activeTab = "settings";
      render();
    }, "quiet", { icon: "settings" }));
    hero.append(ctaRow);
    return hero;
  }
  function renderChronicleView() {
    const view = el("div", "lmem-view");
    const tl = state?.timeline;
    if (!tl) return view;
    const s = state?.settings;
    const lastTurn = tl.cache.lastTurn;
    const triggerAt = s ? s.verbatimTailMessages + s.maxChapterMessages : 24;
    const progressRatio = triggerAt > 0 ? Math.min(1, tl.pendingMessageCount / triggerAt) : 0;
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
      const batchTxt = s.sealOnSceneShifts && s.minChapterMessages !== s.maxChapterMessages ? `${s.minChapterMessages}\u2013${s.maxChapterMessages}` : `${s.maxChapterMessages}`;
      const modeName = tl.updateMode === "windowed" ? "Window" : tl.updateMode === "lagged" ? `Delay ${Math.max(1, tl.updateLagTurns || 2)}` : tl.updateMode === "manual" ? "Manual" : "Every Reply";
      const schedChip = el("button", "lmem-link-btn", `${modeName} \xB7 ${triggerAt}/${batchTxt}`);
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
    const chronCard = el("div", "lmem-card");
    const chronHead = el("div", "lmem-card-head");
    const chronTitle = el("span", "lmem-section-title");
    chronTitle.append(icon("layers", true), document.createTextNode("Story Chronicle"));
    const chronBtns = el("div", "lmem-toolbar");
    chronBtns.append(
      btn("Seal Chapter", () => send({ type: "seal_chapter_now", chatId: tl.chatId }), "default", { small: true, icon: "book" }),
      btn("Roll Up Arc", () => send({ type: "consolidate_arc_now", chatId: tl.chatId }), "default", { small: true, icon: "layers" })
    );
    chronHead.append(chronTitle, chronBtns);
    chronCard.append(chronHead);
    const volumes = [...tl.volumes ?? []].sort((a, b) => a.number - b.number);
    const arcs = tl.arcs.filter((a) => !a.consolidatedIntoVolumeId).sort((a, b) => a.number - b.number);
    const chapters = tl.chapters.filter((c) => !c.consolidatedIntoArcId).sort((a, b) => a.number - b.number);
    if (volumes.length === 0 && arcs.length === 0 && chapters.length === 0) {
      chronCard.append(el("div", "lmem-empty", "No sealed chapters yet. Chapters seal automatically once your window fills, or click Seal Chapter anytime."));
    } else {
      const spine = el("div", "lmem-timeline");
      const makeChronDetails = (opts) => {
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
          el("strong", "lmem-item-title", opts.title)
        );
        const savedRatio = opts.rawTokens > 0 ? Math.max(0, 1 - opts.compressedTokens / opts.rawTokens) : 0;
        const subRow = el("div", "lmem-item-meta");
        subRow.append(
          el("span", void 0, `${opts.rawTokens}t \u2192 ${opts.compressedTokens}t (${pct(savedRatio)} saved)`),
          ...opts.metaTags.map((t) => el("span", "lmem-mini-badge", t))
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
            metaTags: [`${vol.arcIds.length} arcs`, ...vol.preservedAnchorIds.length > 0 ? [`${vol.preservedAnchorIds.length} anchors`] : []],
            locked: vol.locked
          })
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
            metaTags: [`${arc.chapterIds.length} ch`, ...arc.preservedAnchorIds.length > 0 ? [`${arc.preservedAnchorIds.length} anchors`] : []],
            locked: arc.locked,
            onEdit: () => openArcModal(arc),
            onDelete: () => send({ type: "delete_arc", chatId: tl.chatId, arcId: arc.id })
          })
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
            metaTags: [`#${ch.startMessageIndex}\u2013#${ch.endMessageIndex}`, ch.sealReason === "scene_shift" ? "scene break" : ch.sealReason],
            locked: ch.locked,
            onEdit: () => openChapterModal(ch),
            onDelete: () => send({ type: "delete_chapter", chatId: tl.chatId, chapterId: ch.id })
          })
        );
      }
      chronCard.append(spine);
    }
    view.append(chronCard);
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
    const previewParts = [];
    if (sc.location) previewParts.push(sc.location);
    if (sc.presentCast.length > 0) previewParts.push(`${sc.presentCast.length} present`);
    sceneLeft.append(sceneTitle, el("span", "lmem-scene-preview", previewParts.join(" \xB7 ") || "Auto-detected"));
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
  function renderLedgerItemsInto(container) {
    container.innerHTML = "";
    const tl = state?.timeline;
    if (!tl) return;
    const r = tl.reduced;
    const q = searchFilter.trim().toLocaleLowerCase();
    if (ledgerSubTab === "facts") {
      const items = Object.values(r.facts).filter((f) => (showResolved || f.status === "active") && (!q || f.text.toLocaleLowerCase().includes(q) || f.entities.some((e) => e.toLocaleLowerCase().includes(q)))).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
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
        if (f.evidence) meta.append(el("span", void 0, `msg #${f.evidence.messageIndex}`));
        main.append(meta, el("div", "lmem-item-body", f.text));
        if (f.entities.length > 0) main.append(el("div", "lmem-hint", f.entities.join(" \xB7 ")));
        if (f.evidence?.excerpt) {
          const prov = el("details", "lmem-provenance");
          prov.append(el("summary", void 0, "Source excerpt"), el("blockquote", void 0, f.evidence.excerpt));
          main.append(prov);
        }
        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn("pin", f.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "fact", itemId: f.id, field: "pinned" }), `lmem-icon-btn-xs ${f.pinned ? "active" : ""}`),
          iconBtn("edit", "Edit fact", () => openItemModal("fact", f, f.id), "lmem-icon-btn-xs"),
          iconBtn("trash", "Delete fact", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "fact", itemId: f.id }), "lmem-icon-btn-xs danger")
        );
        box.append(main, rail);
        container.append(box);
      }
    } else if (ledgerSubTab === "threads") {
      const items = Object.values(r.threads).filter((t) => (showResolved || t.status === "open") && (!q || t.title.toLocaleLowerCase().includes(q) || t.summary.toLocaleLowerCase().includes(q))).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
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
        if (t.entities.length > 0) meta.append(el("span", void 0, t.entities.join(" \xB7 ")));
        main.append(meta, el("div", "lmem-item-title", t.title), el("div", "lmem-item-body", t.summary));
        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn("pin", t.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "thread", itemId: t.id, field: "pinned" }), `lmem-icon-btn-xs ${t.pinned ? "active" : ""}`),
          iconBtn("check", t.status === "open" ? "Resolve thread" : "Reopen thread", () => send({ type: "set_item_status", chatId: tl.chatId, itemKind: "thread", itemId: t.id, status: t.status === "open" ? "resolved" : "open" }), "lmem-icon-btn-xs good"),
          iconBtn("edit", "Edit thread", () => openItemModal("thread", t, t.id), "lmem-icon-btn-xs")
        );
        box.append(main, rail);
        container.append(box);
      }
    } else if (ledgerSubTab === "anchors") {
      const items = Object.values(r.anchors).filter(
        (a) => (showResolved || a.status === "active") && (!q || a.quote.toLocaleLowerCase().includes(q) || a.note.toLocaleLowerCase().includes(q) || a.kind.toLocaleLowerCase().includes(q) || a.entities.some((e) => e.toLocaleLowerCase().includes(q)))
      ).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) {
        container.append(
          el("div", "lmem-empty", "No matching verbatim anchors. Exact vows, nicknames, injuries, and key items survive Arc & Volume rollups verbatim.")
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
        if (anchor.entities.length > 0) meta.append(el("span", void 0, anchor.entities.join(" \xB7 ")));
        main.append(meta, el("div", "lmem-quote", formatAnchorQuote(anchor.quote)));
        if (anchor.note) main.append(el("div", "lmem-hint", anchor.note));
        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn(
            "pin",
            anchor.pinned ? "Unpin anchor" : "Pin anchor",
            () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "anchor", itemId: anchor.id, field: "pinned" }),
            `lmem-icon-btn-xs ${anchor.pinned ? "active" : ""}`
          ),
          iconBtn(
            "check",
            anchor.status === "active" ? "Mark anchor resolved" : "Reopen anchor",
            () => send({ type: "set_item_status", chatId: tl.chatId, itemKind: "anchor", itemId: anchor.id, status: anchor.status === "active" ? "resolved" : "active" }),
            "lmem-icon-btn-xs good"
          ),
          iconBtn("edit", "Edit anchor", () => openItemModal("anchor", anchor, anchor.id), "lmem-icon-btn-xs"),
          iconBtn("trash", "Delete anchor", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "anchor", itemId: anchor.id }), "lmem-icon-btn-xs danger")
        );
        box.append(main, rail);
        container.append(box);
      }
    } else if (ledgerSubTab === "secrets") {
      const items = Object.values(r.secrets).filter((s) => (showResolved || s.status === "active") && (!q || s.summary.toLocaleLowerCase().includes(q))).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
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
        r1.append(el("span", "lmem-epistemic-dot known"), el("span", "lmem-epistemic-label", "Known by"), document.createTextNode(s.knownBy.join(", ") || "\u2014"));
        const r2 = el("div", "lmem-epistemic-row");
        r2.append(el("span", "lmem-epistemic-dot hidden"), el("span", "lmem-epistemic-label", "Hidden from"), document.createTextNode(s.concealedFrom.join(", ") || "\u2014"));
        ep.append(r1, r2);
        if (s.falseBeliefs.length > 0) {
          const r3 = el("div", "lmem-epistemic-row");
          r3.append(
            el("span", "lmem-epistemic-dot false"),
            el("span", "lmem-epistemic-label", "False beliefs"),
            document.createTextNode(s.falseBeliefs.map((fb) => `${fb.actor} thinks "${fb.belief}"`).join("; "))
          );
          ep.append(r3);
        }
        main.append(ep);
        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn("pin", s.pinned ? "Unpin" : "Force-pin into prompt", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "secret", itemId: s.id, field: "pinned" }), `lmem-icon-btn-xs ${s.pinned ? "active" : ""}`),
          iconBtn("check", s.status === "active" ? "Mark revealed" : "Re-hide secret", () => send({ type: "set_item_status", chatId: tl.chatId, itemKind: "secret", itemId: s.id, status: s.status === "active" ? "revealed" : "active" }), "lmem-icon-btn-xs good"),
          iconBtn("edit", "Edit secret", () => openItemModal("secret", s, s.id), "lmem-icon-btn-xs"),
          iconBtn("trash", "Delete secret", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "secret", itemId: s.id }), "lmem-icon-btn-xs danger")
        );
        box.append(main, rail);
        container.append(box);
      }
    } else {
      const items = Object.values(r.relations).filter((rel) => (showResolved || rel.status === "active") && (!q || `${rel.from} ${rel.to} ${rel.stance} ${rel.summary}`.toLocaleLowerCase().includes(q))).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
      if (items.length === 0) {
        container.append(el("div", "lmem-empty", "No matching relations."));
        return;
      }
      for (const rel of items) {
        const box = el("div", `lmem-item ${rel.pinned ? "pinned" : ""} ${rel.locked ? "locked" : ""}`.trim());
        const main = el("div", "lmem-item-main");
        const meta = el("div", "lmem-item-meta");
        meta.append(el("strong", "lmem-item-title", `${rel.from} \u2192 ${rel.to}`), el("span", "lmem-mini-badge accent", rel.stance));
        main.append(meta, el("div", "lmem-item-body", rel.summary));
        const rail = el("div", "lmem-item-rail");
        rail.append(
          iconBtn("pin", rel.pinned ? "Unpin" : "Pin", () => send({ type: "toggle_item_flag", chatId: tl.chatId, itemKind: "relation", itemId: rel.id, field: "pinned" }), `lmem-icon-btn-xs ${rel.pinned ? "active" : ""}`),
          iconBtn("edit", "Edit relation", () => openItemModal("relation", rel, rel.id), "lmem-icon-btn-xs"),
          iconBtn("trash", "Delete relation", () => send({ type: "delete_item", chatId: tl.chatId, itemKind: "relation", itemId: rel.id }), "lmem-icon-btn-xs danger")
        );
        box.append(main, rail);
        container.append(box);
      }
    }
  }
  function renderLedgerView() {
    const view = el("div", "lmem-view");
    const tl = state?.timeline;
    if (!tl) return view;
    const r = tl.reduced;
    const sub = el("div", "lmem-subnav");
    const tabs = [
      { id: "facts", label: `Facts (${Object.values(r.facts).filter((f) => f.status === "active").length})` },
      { id: "threads", label: `Threads (${Object.values(r.threads).filter((t) => t.status === "open").length})` },
      { id: "anchors", label: `Anchors (${Object.values(r.anchors).filter((a) => a.status === "active").length})` },
      { id: "secrets", label: `Secrets (${Object.values(r.secrets).filter((s) => s.status === "active").length})` },
      { id: "relations", label: `Relations (${Object.values(r.relations).filter((rel) => rel.status === "active").length})` }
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
    search.placeholder = `Search ${ledgerSubTab}\u2026`;
    search.value = searchFilter;
    search.addEventListener("input", () => {
      searchFilter = search.value;
      if (ledgerListHost) renderLedgerItemsInto(ledgerListHost);
    });
    searchWrap.append(search);
    const addKind = ledgerSubTab === "facts" ? "fact" : ledgerSubTab === "threads" ? "thread" : ledgerSubTab === "anchors" ? "anchor" : ledgerSubTab === "secrets" ? "secret" : "relation";
    bar.append(
      searchWrap,
      btn(showResolved ? "Closed: On" : "Closed", () => {
        showResolved = !showResolved;
        render();
      }, showResolved ? "default" : "quiet", { small: true }),
      btn("Add", () => openItemModal(addKind), "primary", { small: true, icon: "plus" })
    );
    view.append(bar);
    ledgerListHost = el("div", "lmem-form");
    renderLedgerItemsInto(ledgerListHost);
    view.append(ledgerListHost);
    return view;
  }
  function renderPreviewView() {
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
            const res = await request({
              type: "preview_prompt",
              requestId: createReqId(),
              chatId: tl.chatId
            });
            previewData = res.preview;
            render();
          } catch (err) {
            showNotice("error", err instanceof Error ? err.message : String(err));
          }
        },
        "primary",
        { small: true, icon: "zap" }
      )
    );
    view.append(headRow);
    const p = previewData ?? state?.lastPreview ?? null;
    if (!p) {
      view.append(el("div", "lmem-empty", "Click 'Compute Live Preview' to inspect exact Zone A (Prefix-Cached) and Zone B (Late-Tail Dynamic) injection, token budgets, and epistemic filtering."));
      return view;
    }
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
    const addLeg = (color, label) => {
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
      pill(`Omitted Secrets: ${p.recallDebug.omittedSecretCount}`, p.recallDebug.omittedSecretCount > 0 ? "good" : "default")
    );
    summaryCard.append(
      bar,
      legend,
      meta,
      el("div", "lmem-hint", `Present Cast: ${p.recallDebug.presentCast.join(", ") || "(none detected)"} \xB7 Prefix Hash: ${p.prefixHash}`)
    );
    view.append(summaryCard);
    const zoneA = el("div", "lmem-card");
    const zoneAText = [
      ...p.splicedVolumes.map((v) => `[Volume ${v.number}: ${v.title}] (${v.tokens}t)
${v.summary}`),
      ...p.splicedArcs.map((a) => `[Arc ${a.number}: ${a.title}] (${a.tokens}t)
${a.summary}`),
      ...p.splicedChapters.map((c) => `[Chapter ${c.number}: ${c.title}] (${c.tokens}t)
${c.summary}`)
    ].join("\n\n");
    const zoneAHead = el("div", "lmem-card-head");
    zoneAHead.append(el("span", "lmem-section-title", `Zone A \u2014 Splice-in-Place Prefix (${p.splicedVolumes.length}V \xB7 ${p.splicedArcs.length}A \xB7 ${p.splicedChapters.length}C)`));
    if (zoneAText) {
      zoneAHead.append(
        iconBtn("copy", "Copy Zone A text", async () => {
          if (await copyToClipboard(zoneAText)) showNotice("success", "Copied Zone A chronicle.");
        }, "lmem-icon-btn-xs")
      );
    }
    zoneA.append(zoneAHead);
    zoneA.append(
      zoneAText ? el("pre", "lmem-code", zoneAText) : el("div", "lmem-hint", "No sealed chapters, arcs, or volumes spliced yet; all chat turns pass verbatim.")
    );
    view.append(zoneA);
    const zoneB = el("div", "lmem-card");
    const zoneBHead = el("div", "lmem-card-head");
    zoneBHead.append(el("span", "lmem-section-title", `Zone B \u2014 Dynamic Late-Tail Recall (${p.dynamicTokens}t)`));
    if (p.dynamicBlock) {
      zoneBHead.append(
        iconBtn("copy", "Copy Zone B text", async () => {
          if (await copyToClipboard(p.dynamicBlock)) showNotice("success", "Copied Zone B recall block.");
        }, "lmem-icon-btn-xs")
      );
    }
    zoneB.append(
      zoneBHead,
      el("pre", "lmem-code", p.dynamicBlock ?? "(Empty \u2014 no active facts, anchors, threads, relations, or eligible secrets yet.)")
    );
    const dbg = p.recallDebug;
    const dbgDet = el("details", "lmem-provenance");
    dbgDet.append(
      el(
        "summary",
        void 0,
        `Recall scoring breakdown (${dbg.includedAnchors.length} anchors \xB7 ${dbg.includedSecrets.length} secrets \xB7 ${dbg.includedThreads.length} threads \xB7 ${dbg.includedRelations.length} rels \xB7 ${dbg.includedFacts.length} facts)`
      )
    );
    const dbgLines = [
      ...dbg.includedAnchors.map((a) => `[anchor score=${a.score}] ${formatAnchorQuote(a.quote)}`),
      ...dbg.includedSecrets.map((s) => `[secret score=${s.score}] ${s.summary} (known: ${s.knownBy.join(", ")})`),
      ...dbg.includedThreads.map((t) => `[thread score=${t.score}] ${t.title}`),
      ...dbg.includedRelations.map((r) => `[relation score=${r.score}] ${r.label}`),
      ...dbg.includedFacts.map((f) => `[fact score=${f.score}] ${f.text}`)
    ];
    dbgDet.append(el("blockquote", void 0, dbgLines.length > 0 ? dbgLines.join("\n") : "No entries scored."));
    zoneB.append(dbgDet);
    view.append(zoneB);
    return view;
  }
  function renderDiagnosticsView() {
    const view = el("div", "lmem-view");
    const tl = state?.timeline;
    if (!tl) return view;
    const s = state?.settings;
    const schedCard = el("div", "lmem-card");
    const schedHead = el("div", "lmem-card-head");
    schedHead.append(
      el("span", "lmem-section-title", "Active Schedule"),
      btn("Configure Schedule", () => {
        activeTab = "settings";
        render();
      }, "quiet", { small: true, icon: "settings" })
    );
    const batchLabel = s ? s.sealOnSceneShifts && s.minChapterMessages !== s.maxChapterMessages ? `${s.minChapterMessages}\u2013${s.maxChapterMessages}` : `${s.maxChapterMessages}` : "\u2014";
    const schedText = tl.updateMode === "windowed" && s ? `Windowed: waits for ${s.verbatimTailMessages + s.maxChapterMessages} unsummarized messages \u2192 extracts & seals the oldest ${batchLabel}, keeping the newest ${s.verbatimTailMessages} untouched.` : tl.updateMode === "lagged" ? `Lagged: extracts ${Math.max(1, tl.updateLagTurns || 2)} turn(s) behind the newest reply.` : tl.updateMode === "manual" ? "Manual: runs only when you click Sync." : s ? `Immediate: extracts after each reply; seals oldest ${batchLabel} once ${s.verbatimTailMessages + s.maxChapterMessages} unsummarized messages build up.` : "Immediate mode.";
    schedCard.append(schedHead, el("div", "lmem-hint", schedText));
    view.append(schedCard);
    const toolsCard = el("div", "lmem-card");
    toolsCard.append(el("span", "lmem-section-title", "Portability & Maintenance"));
    const bar = el("div", "lmem-toolbar");
    bar.append(
      btn("Export JSON", async () => {
        try {
          const res = await request({
            type: "export_archive",
            requestId: createReqId(),
            chatId: tl.chatId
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
            const parsed = JSON.parse(await file.text());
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
      btn("Deactivate", () => send({ type: "deactivate", chatId: tl.chatId }), "quiet", { small: true })
    );
    toolsCard.append(bar);
    view.append(toolsCard);
    const capCard = el("div", "lmem-card");
    capCard.append(el("span", "lmem-section-title", "Host Permissions"));
    const capGrid = el("div", "lmem-cap-grid");
    const pState = state?.permissions;
    const capList = [
      ["interceptor", Boolean(pState?.interceptor)],
      ["generation", Boolean(pState?.generation)],
      ["chat_mutation", Boolean(pState?.chatMutation)],
      ["chats", Boolean(pState?.chats)],
      ["decisions", Boolean(pState?.decisions)],
      ["embeddings", Boolean(pState?.embeddings)],
      ["world_books", Boolean(pState?.worldBooks)]
    ];
    for (const [name, granted] of capList) {
      const row = el("div", granted ? "lmem-cap granted" : "lmem-cap");
      row.append(el("span", "lmem-cap-dot"), el("span", void 0, name), el("strong", void 0, granted ? "ok" : "off"));
      capGrid.append(row);
    }
    capCard.append(capGrid);
    view.append(capCard);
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
            turn.reason === "cache_hit" ? "good" : turn.reason.includes("consolidated") || turn.reason === "chapter_sealed" ? "accent" : "warn"
          ),
          el("span", void 0, `Cached: ${pct(turn.cachedPrefixRatio)}`),
          el("span", void 0, `Saved: ${pct(turn.compressionRatio)}`),
          el("span", void 0, `${turn.splicedVolumeCount ?? 0}V/${turn.splicedArcCount}A/${turn.splicedChapterCount}C`)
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
          el("span", void 0, `${run.durationMs}ms`),
          el("span", "lmem-mini-badge", run.structuredSource)
        );
        if (run.model) meta.append(el("span", void 0, run.model));
        if (run.inputTokens !== null) meta.append(el("span", void 0, `${run.inputTokens} in`));
        main.append(meta, el("div", "lmem-item-body", run.error ?? run.summary));
        item.append(main);
        runsCard.append(item);
      }
    }
    view.append(runsCard);
    return view;
  }
  function renderSettingsView() {
    const view = el("div", "lmem-view");
    if (!state || !settingsDraft) return view;
    const draft = settingsDraft;
    const topBar = el("div", "lmem-card-head");
    const saveBadge = el("span", "lmem-pill lmem-pill-good", "All changes saved");
    saveStatusNode = saveBadge;
    updateSavePill();
    topBar.append(
      saveBadge,
      btn("Save Now", () => void persistDraftSettings(true), "primary", { small: true, icon: "check" })
    );
    view.append(topBar);
    const card1 = el("div", "lmem-card");
    card1.append(el("span", "lmem-section-title", "Sidecar Connection & Model"));
    const connField = el("div", "lmem-field");
    connField.append(el("label", "lmem-label", "Connection Profile"));
    const connSlot = el("div", "lmem-control-slot");
    const connOptions = state.connections.map((c) => ({
      value: c.id,
      label: c.name,
      sublabel: `${c.provider} \xB7 ${c.model}`,
      group: c.provider
    }));
    const onConnChange = (val) => {
      draft.controllerConnectionId = val || null;
      scheduleAutoSave();
      render();
    };
    const connFallback = () => {
      connSlot.innerHTML = "";
      const sel = el("select", "lmem-select");
      const defOpt = el("option", void 0, "Use Active / Chat Connection");
      defOpt.value = "";
      sel.append(defOpt);
      for (const c of state.connections) {
        const opt = el("option", void 0, `${c.name} (${c.provider} \xB7 ${c.model})`);
        opt.value = c.id;
        if (draft.controllerConnectionId === c.id) opt.selected = true;
        sel.append(opt);
      }
      sel.addEventListener("change", () => onConnChange(sel.value));
      connSlot.append(sel);
    };
    if (typeof ctx.components?.mountSelect === "function") {
      queueMount(
        () => ctx.components.mountSelect(connSlot, {
          value: draft.controllerConnectionId ?? "",
          options: connOptions,
          placeholder: "Use Active / Chat Connection",
          searchPlaceholder: "Search connections\u2026",
          emptyMessage: "No LLM connections found.",
          clearable: true,
          clearLabel: "Use Active / Chat Connection",
          ariaLabel: "Sidecar connection profile",
          onChange: onConnChange
        }),
        connFallback
      );
    } else {
      connFallback();
    }
    connField.append(connSlot);
    const modelField = el("div", "lmem-field");
    modelField.append(el("label", "lmem-label", "Model Override"));
    const modelSlot = el("div", "lmem-control-slot");
    const selectedConn = state.connections.find((c) => c.id === draft.controllerConnectionId);
    const onModelChange = (val) => {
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
        () => ctx.components.mountModelCombobox(modelSlot, {
          value: draft.controllerModel,
          connection: draft.controllerConnectionId ? { kind: "llm", id: draft.controllerConnectionId } : { kind: "llm" },
          appearance: "standard",
          placeholder: selectedConn?.model || "Use connection default",
          browseHint: selectedConn?.model ? `Connection default: ${selectedConn.model}` : "Leave blank to use the active connection's default model.",
          emptyMessage: "No models returned by this connection.",
          disabled: !state?.permissions.generation,
          onChange: onModelChange
        }),
        modelFallback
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
            const res = await request({
              type: "test_controller",
              requestId: createReqId(),
              chatId: state?.activeChatId ?? null,
              settings: draft
            });
            testResult = { ok: res.ok, message: `${res.message}${res.model ? ` (${res.model})` : ""}` };
            render();
          } catch (err) {
            testResult = { ok: false, message: err instanceof Error ? err.message : String(err) };
            render();
          }
        },
        "default",
        { small: true, icon: "zap" }
      )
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
      testRow
    );
    view.append(card1);
    const card2 = el("div", "lmem-card");
    const card2Head = el("div", "lmem-card-head");
    card2Head.append(el("span", "lmem-section-title", "Schedule & Chapter Window"));
    card2.append(card2Head);
    const tl = state.timeline;
    const currentMode = tl?.updateMode ?? "immediate";
    const presetRow = el("div", "lmem-preset-row");
    const applyPreset = (label, patch, updateMode) => {
      Object.assign(draft, patch);
      if (updateMode && state?.activeChatId) {
        send({ type: "set_update_policy", chatId: state.activeChatId, mode: updateMode, lagTurns: 0 });
      }
      scheduleAutoSave();
      render();
      showNotice("info", `Applied "${label}" preset.`);
    };
    const makePreset = (label, patch, mode) => {
      const chip = el("button", "lmem-preset-chip", label);
      chip.type = "button";
      chip.addEventListener("click", () => applyPreset(label, patch, mode));
      return chip;
    };
    presetRow.append(
      makePreset("40 / 20 Window", { verbatimTailMessages: 20, minChapterMessages: 20, maxChapterMessages: 20, sealOnSceneShifts: false, dynamicTokenBudget: 1600 }, "windowed"),
      makePreset("24 / 16 Scene-Aware", { verbatimTailMessages: 8, minChapterMessages: 8, maxChapterMessages: 16, sealOnSceneShifts: true, dynamicTokenBudget: 1400 }, "immediate"),
      makePreset("30 / 20 Marathon", { verbatimTailMessages: 10, minChapterMessages: 12, maxChapterMessages: 20, chaptersPerArc: 4, arcsPerVolume: 3, sealOnSceneShifts: true }),
      makePreset("16 / 10 Tight", { verbatimTailMessages: 6, minChapterMessages: 6, maxChapterMessages: 10, dynamicTokenBudget: 900 })
    );
    card2.append(presetRow);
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
      const sealLabel = minC === maxC ? `${maxC}` : `${minC}\u2013${maxC}`;
      const triggerLabel = triggerMin === triggerMax ? `${triggerMax}` : `${triggerMin}\u2013${triggerMax}`;
      sealSeg.style.flexGrow = String(maxC);
      keepSeg.style.flexGrow = String(tail);
      sealSeg.textContent = `Summarize oldest ${sealLabel}`;
      keepSeg.textContent = `Keep newest ${tail}`;
      vizSummary.innerHTML = "";
      const add = (txt, bold = false) => {
        vizSummary.append(bold ? el("strong", void 0, txt) : document.createTextNode(txt));
      };
      if (currentMode === "windowed") {
        add("Zero sidecar calls until ");
        add(`${triggerLabel} unsummarized messages`, true);
        add(" accumulate \u2192 summarizes the ");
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
        "Run chapter summary once this many unsummarized messages exist."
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
        "How many of the oldest messages get compressed into a chapter."
      )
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
          "May seal early if a scene shift happens between this count and Summarize oldest."
        )
      );
    }
    card2.append(viz);
    const modeField = el("div", "lmem-field");
    modeField.append(el("label", "lmem-label", "When should background extraction run?"));
    const modeGrid = el("div", "lmem-mode-grid");
    const modeLabels = [
      ["windowed", "Window Only"],
      ["immediate", "Every Reply"],
      ["lagged", "Delay N Turns"],
      ["manual", "Manual Only"]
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
          lagTurns: mode === "lagged" ? Math.max(1, tl.updateLagTurns || 2) : 0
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
          "Lets you swipe recent replies freely before facts are extracted."
        )
      );
    }
    card2.append(
      renderSwitchControl(
        "Seal early at scene breaks",
        draft.decisionsEnabled ? "Uses your Decision model (~50ms) to cut chapters cleanly between scenes instead of mid-dialogue." : "Cuts chapters between scenes instead of mid-dialogue. Turn off for strict fixed counts.",
        draft.sealOnSceneShifts,
        (v) => {
          draft.sealOnSceneShifts = v;
          if (!v) draft.minChapterMessages = draft.maxChapterMessages;
          scheduleAutoSave();
          render();
        }
      )
    );
    const perTurnMode = currentMode === "immediate" || currentMode === "lagged";
    if (draft.sealOnSceneShifts || perTurnMode) {
      const activeGatesSummary = [
        draft.sealOnSceneShifts ? "Scene-break detection" : null,
        perTurnMode && draft.decisionSkipFiller ? "Filler-turn skip" : null
      ].filter(Boolean);
      const decDesc = draft.sealOnSceneShifts && perTurnMode ? "Optional ~50ms classifier (Jev / Mercury Decide) that detects scene breaks and skips filler turns before calling the full sidecar LLM." : draft.sealOnSceneShifts ? "Optional ~50ms classifier (Jev / Mercury Decide) that detects clean scene breaks without running full sidecar LLM calls." : "Optional ~50ms classifier (Jev / Mercury Decide) that skips pure banter/filler turns before calling the full sidecar LLM.";
      card2.append(
        renderSwitchControl(
          "Use Decision model",
          decDesc,
          draft.decisionsEnabled,
          (v) => {
            draft.decisionsEnabled = v;
            scheduleAutoSave();
            render();
          }
        )
      );
      if (draft.decisionsEnabled) {
        const sub = el("div", "lmem-subpanel");
        if (!state.permissions.decisions) {
          sub.append(pill("Grant 'decisions' permission in Lumiverse Extensions", "warn"));
        }
        const decConnField = el("div", "lmem-field");
        decConnField.append(el("label", "lmem-label", "Decision Connection"));
        const decConnSlot = el("div", "lmem-control-slot");
        const decOptions = (state.decisionConnections ?? []).map((c) => ({
          value: c.id,
          label: c.name,
          sublabel: `${c.provider} \xB7 ${c.model}`,
          group: c.provider
        }));
        const onDecConnChange = (val) => {
          draft.decisionConnectionId = val || null;
          scheduleAutoSave();
        };
        const decFallback = () => {
          decConnSlot.innerHTML = "";
          const sel = el("select", "lmem-select");
          const defOpt = el("option", void 0, "Use Default Decision Connection");
          defOpt.value = "";
          sel.append(defOpt);
          for (const c of state.decisionConnections ?? []) {
            const opt = el("option", void 0, `${c.name} (${c.provider} \xB7 ${c.model})`);
            opt.value = c.id;
            if (draft.decisionConnectionId === c.id) opt.selected = true;
            sel.append(opt);
          }
          sel.addEventListener("change", () => onDecConnChange(sel.value));
          decConnSlot.append(sel);
        };
        if (typeof ctx.components?.mountSelect === "function") {
          queueMount(
            () => ctx.components.mountSelect(decConnSlot, {
              value: draft.decisionConnectionId ?? "",
              options: decOptions,
              placeholder: "Use Default Decision Connection",
              searchPlaceholder: "Search Decision connections\u2026",
              emptyMessage: "No Decision connections configured in Lumiverse Settings.",
              clearable: true,
              clearLabel: "Use Default Decision Connection",
              ariaLabel: "Decision connection",
              onChange: onDecConnChange
            }),
            decFallback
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
            "Higher = stricter (default 0.65)."
          )
        );
        const decTestRow = el("div", "lmem-toolbar");
        decTestRow.append(
          btn(
            "Test Decision Model",
            async () => {
              decisionTestResult = null;
              try {
                const res = await request({
                  type: "test_decisions",
                  requestId: createReqId(),
                  settings: draft
                });
                decisionTestResult = { ok: res.ok, message: `${res.message}${res.model ? ` (${res.model})` : ""}` };
                render();
              } catch (err) {
                decisionTestResult = { ok: false, message: err instanceof Error ? err.message : String(err) };
                render();
              }
            },
            "default",
            { small: true, icon: "zap" }
          )
        );
        if (decisionTestResult) {
          decTestRow.append(
            pill(decisionTestResult.ok ? "OK" : "Failed", decisionTestResult.ok ? "good" : "danger"),
            el("span", "lmem-hint", decisionTestResult.message)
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
              }
            )
          );
        }
        sub.append(
          el("div", "lmem-hint", `Active gates: ${activeGatesSummary.join(" + ") || "None"}.`),
          decTestRow
        );
        card2.append(sub);
      }
    }
    view.append(card2);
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
      })
    );
    view.append(card3);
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
      })
    );
    const gBudget = el("div", "lmem-field-row");
    gBudget.append(
      renderNumberField("Active memory budget (tokens)", draft.dynamicTokenBudget, 300, 8e3, 100, true, (n) => {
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
        "Smaller = higher KV cache hit rate."
      )
    );
    const roleField = el("div", "lmem-field");
    roleField.append(el("label", "lmem-label", "Chronicle message role"));
    const roleSlot = el("div", "lmem-control-slot");
    const roleOptions = [
      { value: "system", label: "system", sublabel: "Default chronicle role" },
      { value: "assistant", label: "assistant", sublabel: "Best for Anthropic / strict roles" },
      { value: "user", label: "user", sublabel: "Alternative role" }
    ];
    const onRoleChange = (val) => {
      draft.chronicleRole = val;
      scheduleAutoSave();
    };
    const roleFallback = () => {
      roleSlot.innerHTML = "";
      const sel = el("select", "lmem-select");
      for (const o of roleOptions) {
        const opt = el("option", void 0, `${o.label} \u2014 ${o.sublabel ?? ""}`);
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
        roleFallback
      );
    } else {
      roleFallback();
    }
    roleField.append(roleSlot);
    const placeField = el("div", "lmem-field");
    placeField.append(el("label", "lmem-label", "Active memory placement"));
    const placeSlot = el("div", "lmem-control-slot");
    const placeOptions = [
      { value: "late_tail", label: "Near end of chat (Best KV Cache)", sublabel: "Keeps ~90% prefix cached every turn" },
      { value: "before_verbatim", label: "Before recent verbatim turns", sublabel: "Right after sealed chapters" },
      { value: "system_top", label: "Top of system prompt", sublabel: "Legacy placement" }
    ];
    const onPlaceChange = (val) => {
      draft.injectionPlacement = val;
      scheduleAutoSave();
    };
    const placeFallback = () => {
      placeSlot.innerHTML = "";
      const sel = el("select", "lmem-select");
      for (const o of placeOptions) {
        const opt = el("option", void 0, `${o.label} \u2014 ${o.sublabel ?? ""}`);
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
        placeFallback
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
      })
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
      })
    );
    adv.append(advHead, advBody);
    view.append(adv);
    return view;
  }
  function render() {
    const prevScrollTop = drawer.root.scrollTop;
    destroyMountedComponents();
    saveStatusNode = null;
    ledgerListHost = null;
    root.innerHTML = "";
    root.append(renderHeader());
    if (state?.busy.working && state.busy.phase) {
      const live = el("div", "lmem-live-banner");
      live.append(el("span", "lmem-pulse"), el("span", void 0, state.busy.phase));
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
        }, "lmem-icon-btn-xs")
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
        }, "lmem-icon-btn-xs")
      );
      root.append(errBox);
    }
    const tl = state?.timeline;
    if (!tl || !tl.active) {
      if (activeTab === "settings") {
        const back = el("div", "lmem-toolbar");
        back.append(btn("\u2190 Back", () => {
          activeTab = "chronicle";
          render();
        }, "quiet", { small: true }));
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
    const navItems = [
      { id: "chronicle", label: "Chronicle", icon: "chronicle" },
      { id: "ledger", label: "Ledger", icon: "ledger" },
      { id: "preview", label: "Preview", icon: "preview" },
      { id: "diagnostics", label: "Health", icon: "health" },
      { id: "settings", label: "Settings", icon: "settings" }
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
    const msg = raw;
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
  for (const ev of ["CHAT_SWITCHED", "CHAT_CHANGED"]) {
    cleanups.push(ctx.events.on(ev, () => setTimeout(syncContext, 0)));
  }
  cleanups.push(ctx.events.on("PERMISSION_CHANGED", syncContext));
  if (connectionsApi) {
    cleanups.push(
      connectionsApi.subscribe(() => {
        send({ type: "connection_context", activeConnectionId: activeConnectionId() });
      })
    );
  }
  render();
  ctx.ready();
  const initial = safeActiveChat(ctx);
  send({
    type: "ready",
    chatId: initial.chatId,
    characterId: initial.characterId,
    activeConnectionId: activeConnectionId()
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
      }
    }
    ctx.dom.cleanup();
  };
}
export {
  setup
};
