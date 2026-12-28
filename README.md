<div align="center">

# LumiMemory

**Cache-native, event-sourced long-term memory & chronicle engine for Lumiverse.**

[![Version](https://img.shields.io/badge/version-1.0.0-8b7cf6)](./spindle.json)
[![Lumiverse](https://img.shields.io/badge/Lumiverse-%E2%89%A5%201.1.6-d4a35a)](https://github.com/prolix-oc/Lumiverse)
[![Status](https://img.shields.io/badge/status-stable-6f9f78)](https://github.com/Archkr/Lumiverse-LumiMemory)
[![License](https://img.shields.io/badge/license-Lumiverse%20Community%202.2-6f9f78)](./LICENSE.md)

*Compress thousands of turns without busting your KV cache, losing Chekhov's guns, or leaking secrets.*

</div>

LumiMemory is a preset-agnostic long-term memory extension for [Lumiverse](https://lumiverse.chat). It pairs **prefix-stable, splice-in-place delta chronicles** (**Chapters -> Arcs -> Volumes**) with an **event-sourced structured ledger** injected cleanly near the end of your prompt. This keeps KV prompt caches warm while tracking facts, open threads, relationships, immutable verbatim anchors, and per-character secrets.

It requires no special prose preset, never mutates or deletes your original chat messages, and runs zero blocking LLM calls during normal replies.

> **Privacy note:** LumiMemory stores per-chat chronicles and ledgers in Lumiverse's per-user extension storage (`userStorage`) as ordinary JSON. Background analysis sends chat excerpts to the sidecar connection (and optional Decision model connection) you configure.

---

## Table of contents

1. [At a glance](#at-a-glance)
2. [Why LumiMemory](#why-lumimemory)
3. [How it works](#how-it-works)
4. [Compatibility](#compatibility)
5. [Installation](#installation)
6. [Quick start](#quick-start)
7. [The drawer & built-in Guide](#the-drawer--built-in-guide)
8. [Chronicle tiers & Verbatim Anchors](#chronicle-tiers--verbatim-anchors)
9. [Epistemic secret isolation](#epistemic-secret-isolation)
10. [Two-zone KV cache architecture](#two-zone-kv-cache-architecture)
11. [Timeline provenance, swipes & forks](#timeline-provenance-swipes--forks)
12. [Settings reference](#settings-reference)
13. [Permissions](#permissions)
14. [Privacy, portability & World Book export](#privacy-portability--world-book-export)
15. [Extension interoperability](#extension-interoperability)
16. [Troubleshooting](#troubleshooting)
17. [Development & 200-turn replay benchmark](#development--200-turn-replay-benchmark)
18. [License](#license)

---

## At a glance

| Feature | What it does |
|---|---|
| **Two-Zone KV Cache Compiler** | Splices immutable **Volumes / Arcs / Chapters** into the cached prefix (**Zone A**) and places dynamic scene recall near the end (**Zone B**), preserving ~85-95% prefix KV cache hits on normal turns without disabling dynamic tracking. |
| **Three-Tier Delta Compression** | Compresses older turns into **Chapters -> Arcs -> Volumes**, recording only narrative deltas against prior chronicle context instead of wasting tokens restating established lore. |
| **Direct Window & Schedule Controls** | Set exact **Trigger at** and **Summarize oldest** message counts (such as `40 / 20` with zero sidecar calls in between), pick one-click presets, or seal early on natural scene shifts. |
| **Immutable Verbatim Anchors** | Exact vows, nicknames, injuries, distinctive items, and hooks survive **Chapter -> Arc -> Volume** consolidation untouched until explicitly resolved. |
| **Event-Sourced Ledger** | Appends typed delta events (`add`, `supersede`, `retract`, `open`, `resolve`, `abandon`, `reveal`) and folds them via a pure deterministic reducer (`state = reduce(events)`), avoiding mutable prose drift. |
| **Centrality-Based Retention** | Scores recall by pinned status, present-cast overlap, open-thread graph centrality, lexical match, and optional semantic embeddings so rare Chekhov's guns are never evicted for being old or short. |
| **Epistemic Secret Isolation** | Tracks `knownBy`, `concealedFrom`, and `falseBeliefs`. Omits unpinned secrets completely when nobody who knows them is present in the scene, preventing omniscient LLM leakage. |
| **Host-Clipped History Safe** | Flushes sealed Volumes, Arcs, and Chapters in exact chronological order even when Lumiverse clips older messages on small context windows. |
| **Hash-Pinned Swipes & Forks** | Anchors every event and chapter to message IDs + content fingerprints. Swipes, edits, deletions, and `CHAT_FORKED` branches stay cleanly synchronized with zero ghost facts. |
| **Zero Blocking Calls** | Prompt interception is purely local and fast; sidecar extraction, sealing, and consolidation run asynchronously after replies finish. |
| **Decision Model Gating** | Optional native `decisions-v1` (Jev / Mercury Decide) integration detects clean scene breaks in ~50ms (even in **Window Only** mode) and skips full LLM extraction on filler/banter turns while never skipping verbatim anchors. |
| **Adaptive Thinking Fallback** | **Minimize Sidecar Thinking** turns thinking off when supported, and automatically falls back to low-effort adaptive thinking (`effort: "low"`) on models that require it (such as newer Claude models). |
| **Native Multi-Page Guide** | Ships a searchable 6-page contextual guide rendered directly in Lumiverse's native Guide viewer. |
| **Portable & Cache-Aware** | Notifies **LumiCache** (`cache_epoch.<chatId>`) on planned rollups, imports/exports JSON archives, and exports snapshots to standard Lumiverse World Books. |

---

## Why LumiMemory

Long-running roleplay memory systems tend to fail in six predictable ways:

| Common failure mode | How LumiMemory prevents it |
|---|---|
| **Prefix KV cache busting** | Dynamic state is injected in **Zone B** (near the end of the prompt) rather than mutating the top of the prompt or forcing Codex categories to become permanent constant bloat. |
| **Telephone-game Codex drift** | Instead of rewriting freeform prose records every batch, the sidecar emits typed delta events reduced deterministically alongside locked manual edits. |
| **Chekhov's-gun eviction** | Retention never drops "least-updated" or short records; open threads, active anchors, and high-centrality facts stay protected across hundreds of turns. |
| **Sterilized summaries** | Exact wording, vows, injuries, nicknames, and key items live in **Verbatim Anchors** that are never re-summarized during Arc or Volume rollups. |
| **Omniscient secret leakage** | Secrets are partitioned by `knownBy` / `concealedFrom` / `falseBeliefs` and withheld completely when nobody who knows them is in the current scene. |
| **Ghost facts after swipes/forks** | Every event and chapter stores message content hashes; editing or swiping a turn automatically prunes only invalidated downstream state. |

---

## How it works

```mermaid
flowchart TD
    A[Completed assistant turn] --> B[Hash-pinned transcript reconciliation]
    B --> C[Optional Decision model gate + async sidecar deltas]
    C --> D["Deterministic reducer: state = reduce(events, overrides)"]
    D --> E{Scene break or window trigger reached?}
    E -- Yes --> F[Seal delta Chapter -> consolidate Arc -> Volume]
    E -- No --> G[Persist ledger & refresh optional embeddings]
    F --> G
    G --> H[Notify LumiCache epoch on planned rollups]

    I[Next generation starts] --> J[Zone A: Splice immutable Volumes/Arcs/Chapters in place]
    J --> K[Zone B: Inject scene-scoped Anchors, Secrets, Threads, Relations & Facts near tail]
    K --> L[Send prompt with Prompt Breakdown attribution & KV telemetry]
```

1. **You activate a chat.** New chats stay inactive until you click **Activate on This Chat**.
2. **Non-blocking background sync runs after replies land.** Depending on your schedule (**Window Only**, **Every Reply**, **Delay N Turns**, or **Manual Only**), LumiMemory reconciles message fingerprints, extracts structured delta events, and seals chapters at your trigger count or natural scene breaks.
3. **State is folded deterministically.** Every fact, thread, secret, relation, and verbatim anchor is derived by replaying valid events plus your manual overrides and locks.
4. **Prompt compilation runs locally with zero LLM wait.** The interceptor splices byte-identical **Zone A** chronicle entries in place and appends a budgeted **Zone B** `<lumi_memory_context>` block right before the last *K* verbatim turns.
5. **You stay in full control.** Any item, chapter, arc, or scene field can be edited, pinned, locked, resolved, exported as JSON, or exported to a Lumiverse World Book.

---

## Compatibility

| Requirement | Value |
|---|---|
| Lumiverse | `1.1.6` or newer (native multi-page Guide supported on current hosts) |
| Extension version | `1.0.0` |
| Essential permissions | `interceptor`, `generation`, `chat_mutation` |
| Optional permissions | `chats`, `characters`, `personas`, `ui_panels`, `decisions`, `embeddings`, `world_books` |
| Sidecar connection | Any saved Lumiverse connection (dedicated profile or active chat fallback) |
| Build output | Committed `dist/backend.js` and `dist/frontend.js` |

LumiMemory degrades gracefully by capability: Decision models, semantic embeddings, and World Book export are completely optional and never block core memory or normal chat.

---

## Installation

### Install from GitHub

```text
1. Copy:    https://github.com/Archkr/Lumiverse-LumiMemory
2. Open:    Lumiverse -> Extensions -> Install
3. Paste:   the repository URL and click Install
4. Enable:  LumiMemory and grant the permissions you want to use
5. Open:    LumiMemory (Memory) in the drawer or Command Palette
```

Because `dist/backend.js` and `dist/frontend.js` are bundled, no local build step is required for normal installation.

---

## Quick start

| Step | Action | Where |
|---|---|---|
| 1 | Open any character or group chat | Lumiverse |
| 2 | Open the **LumiMemory** (`Memory`) drawer tab | Drawer or `Ctrl+K` |
| 3 | Click **Configure Sidecar** and choose a fast, JSON-capable connection | Settings |
| 4 | Click **Test Sidecar** to confirm structured output works | Settings |
| 5 | Pick a window preset (such as `40 / 20 Window` or `24 / 16 Scene-Aware`) or set **Trigger at** and **Summarize oldest** directly | Settings |
| 6 | Return and click **Activate on This Chat** | Chronicle |
| 7 | Open **Preview -> Compute Live Preview** (or Lumiverse's Prompt Breakdown) to inspect Zone A + Zone B | Preview |

---

## The drawer & built-in Guide

Click the **Guide** (`?`) button in the LumiMemory drawer header at any time to open the searchable multi-page documentation directly inside Lumiverse's native Guide viewer. Any error or notice banner shown below the header can be dismissed directly with its `x` button, and the sidebar icon displays a live status badge when pending messages or errors need attention.

<details open>
<summary><b>Chronicle</b>: window progress strip, Story Chronicle timeline, and collapsible Active Scene</summary>

- Compact window progress strip showing unsummarized message progress toward your next chapter trigger, live cache/savings pills when active, and a clickable schedule shortcut to Settings.
- **Story Chronicle** front and center: manual **Seal Chapter** and **Roll Up Arc** buttons, plus collapsible **Volumes**, **Arcs**, and **Chapters** with token savings (`raw -> compressed`), seal reason tags (`scene break` / `window_cap` / `manual`), inline editing, locking, and unpacking.
- Compact **Active Scene** footer (collapsed by default) showing location and present cast count at a glance, expandable to view or edit full scene details.

</details>

<details>
<summary><b>Ledger</b>: searchable Facts, Threads, Verbatim Anchors, Epistemic Secrets &amp; Relations</summary>

- Sub-tabs for **Facts**, **Threads**, **Anchors**, **Secrets**, and **Relations** with instant live search and a **Closed** toggle.
- Full CRUD modals to add, edit, pin, lock, resolve, reopen, reveal, or delete entries.
- **Anchors** store exact vows, nicknames, injuries, items, hooks, and quotes that survive **Chapter -> Arc -> Volume** rollups verbatim.
- **Secrets** render an **Epistemic Guard** card displaying **Known by**, **Hidden from**, and **False beliefs** clearly.
- Source provenance tags (`msg #14`) and expandable source excerpts show where each entry originated.

</details>

<details>
<summary><b>Preview</b>: Two-Zone Prompt &amp; Cache Inspector</summary>

- Computes the exact outgoing **Zone A** (spliced Volumes, Arcs, Chapters) and **Zone B** (`<lumi_memory_context>`) blocks on demand.
- Visual **Two-Zone bar** breaking down **Zone A Cached Prefix**, **Zone B Dynamic**, and **Trailing Verbatim**.
- Reports **Compression**, **Placement**, **Omitted Secrets**, **Present Cast**, **Prefix Hash**, one-click copy buttons, and an expandable **Recall scoring breakdown**.

</details>

<details>
<summary><b>Health</b>: active schedule summary, KV telemetry, sidecar logs &amp; portability</summary>

- **Active Schedule** summary card with a direct **Configure Schedule** shortcut into Settings.
- **Portability & Maintenance** actions: **Export JSON**, **Import JSON** (matching-chat restore or sequel checkpoint), **Export World Book**, **Rebuild Unlocked**, and **Deactivate**.
- **Host Permissions** status grid (`interceptor`, `generation`, `chat_mutation`, `chats`, `decisions`, `embeddings`, `world_books`).
- **KV Cache Telemetry** turn-by-turn log (`cache_hit`, `chapter_sealed`, `arc_consolidated`, `volume_consolidated`, `cold_start`) with cache-ratio bars.
- **Recent Sidecar Runs** log (operation, latency, structured source `tool` / `content_json` / `reasoning_json`, model, input tokens, and errors).

</details>

<details>
<summary><b>Settings</b>: sidecar model, unified schedule &amp; chapter window, Decision model, and advanced tuning</summary>

- **Sidecar Connection & Model:** Native Lumiverse **Connection Profile** select, **Model Override** combobox, **Minimize Sidecar Thinking** toggle (with automatic Anthropic adaptive-thinking fallback), and **Test Sidecar**.
- **Schedule & Chapter Window:** One-click presets (`40 / 20 Window`, `24 / 16 Scene-Aware`, `30 / 20 Marathon`, `16 / 10 Tight`), direct **Trigger at (messages)** and **Summarize oldest (messages)** steppers with a live visual window bar, extraction schedule selector (`Window Only`, `Every Reply`, `Delay N Turns`, `Manual Only`), **Seal early at scene breaks**, and inline **Use Decision model** controls (shown only when scene-break sealing or per-turn extraction is active).
- **Memory Behavior:** **Only inject secrets when a knower is present** and **Semantic memory search**.
- **Advanced Tuning (Rollups, Cache & Model):** Collapsible accordion for Arc/Volume rollup sizes, active memory token budget, late-tail depth, placement, chronicle message role, sidecar temperature/timeout, and auto-seal/rollup toggles.

</details>

---

## Chronicle tiers & Verbatim Anchors

| Tier | Trigger | Role in prompt |
|---|---|---|
| **Kept Recent Messages** | `Trigger at - Summarize oldest` recent messages (default: `8`) | Sent word-for-word to preserve immediate voice, micro-actions, and dialogue flow. |
| **Chapter** | Reaches **Trigger at**, or detects a scene break inside `[Earliest scene-break size, Summarize oldest]` | Spliced in place as a dense **delta summary** (only new developments since prior chapters). |
| **Arc** | Every **Chapters per Arc** sealed chapters (default: `5`) | Consolidates oldest chapters into one compact Arc while keeping active anchors untouched. |
| **Volume** | Every **Arcs per Volume** sealed arcs (default: `4`) | Consolidates oldest arcs for marathon 1,000+ turn campaigns while keeping active anchors untouched. |
| **Verbatim Anchor** | Extracted on vows, nicknames, injuries, distinctive objects, hooks, or added manually | Stored outside prose rollups and injected verbatim in Zone B until explicitly resolved. |

Even if Lumiverse clips older chat turns to fit a small context window, LumiMemory tracks every chronicle entry's `[startMessageIndex, endMessageIndex]` range and flushes all earlier Volumes, Arcs, and Chapters in exact chronological order right before the first surviving history turn.

---

## Epistemic secret isolation

Each secret tracks three explicit sets:
- **Known by:** characters who actually know the truth.
- **Concealed from:** characters who must not act on it.
- **False beliefs:** specific misconceptions held by unaware characters.

**Example:** Suppose *Vesper poisoned the duke's wine* (`knownBy: [Vesper]`, `concealedFrom: [Rowan, Elara]`, `falseBeliefs: [Rowan: "The duke caught a winter fever"]`):
- **When only Rowan and Elara are in the scene:** With **Only inject secrets when a knower is present** enabled, the secret is **completely omitted** from `<lumi_memory_context>` (0% leakage risk).
- **When Vesper enters the scene:** The secret is injected with an explicit boundary guardrail:
  ```text
  Epistemic Boundaries (characters who do NOT know a secret MUST NOT act on it):
  - Vesper poisoned the duke's wine cellar. (Known by: Vesper | Concealed from: Rowan, Elara | False beliefs: Rowan believes "The duke caught a winter fever")
  ```

---

## Two-zone KV cache architecture

```text
[ System Prompt & Character Card ]     --+
[ Zone A: Volume 1 (byte-immutable) ]    |
[ Zone A: Arc 5    (byte-immutable) ]    +-> Cached Prefix (byte-identical across normal turns)
[ Zone A: Chap 21  (byte-immutable) ]    |
[ Older Verbatim Turns (N-8 .. N-3) ]  --+
[ Zone B: <lumi_memory_context> ]      --> Dynamic Late-Tail (re-evaluated per scene, ~1-2% of prompt)
[ Latest K Verbatim Turns (N-2 .. N) ] --> New turn suffix
```

- **Why this beats constant Codex blocks:** Putting dynamic state at the top of the prompt busts KV caches whenever a single fact changes, or forces disabling dynamic tracking just to stay cache-friendly. Putting Zone B near the end of the chat (`Messages after memory block`, default `2`) keeps the entire prefix before Zone B byte-identical on every non-seal turn while keeping every dynamic feature fully active.
- **Anthropic / strict-role compatibility:** Set **Advanced Tuning -> Chronicle message role** to `assistant` if your provider merges or rejects mid-conversation `system` messages.
- **LumiCache awareness:** Whenever a planned chapter seal, arc consolidation, or volume consolidation occurs, LumiMemory publishes `cache_epoch.<chatId>` via `spindle.rpcPool` so **LumiCache** recognizes the transition as an intentional rollup window.

---

## Timeline provenance, swipes & forks

- Every extracted event stores `{ messageId, messageIndex, contentHash, excerpt }`.
- Every sealed chapter stores `sourceMessageIds` and per-message `sourceFingerprints`.
- When you **swipe**, **edit**, or **delete** an earlier message:
  1. `reconcileTimelineWithTranscript` detects the exact hash mismatch.
  2. Any event tied to the modified or deleted message is pruned immediately.
  3. Any unlocked chapter covering that message (and any unlocked parent arc/volume) is unpacked/invalidated so the modified turn re-enters the pending queue cleanly.
  4. The reduced ledger is recomputed deterministically from surviving events + manual overrides with **zero ghost facts**.
- When you **fork a chat** (`CHAT_FORKED`), LumiMemory automatically clones and remaps every event, chapter, arc, and volume inside the shared pre-fork prefix into the new chat ID while dropping all post-fork events.

---

## Settings reference

Settings save automatically as you edit them (or immediately via **Save Now**).

### Sidecar Connection & Model

| Setting | Default | Description |
|---|---|---|
| **Connection Profile** | Active / chat connection | Dedicated Lumiverse LLM connection for background sidecar calls. |
| **Model Override** | *(connection default)* | Optional model ID override browsed from the selected connection. |
| **Minimize Sidecar Thinking** | `true` | Turns thinking off, or automatically uses low-effort adaptive thinking on models that require it (e.g. Claude). |

### Schedule & Chapter Window

| Setting | Default | Description |
|---|---|---|
| **Quick Presets** | `24 / 16 Scene-Aware` | One-click presets: `40 / 20 Window`, `24 / 16 Scene-Aware`, `30 / 20 Marathon`, and `16 / 10 Tight`. |
| **Trigger at (messages)** | `24` | Run chapter compression once this many unsummarized messages accumulate (`6-200`). |
| **Summarize oldest (messages)** | `16` | How many of the oldest unsummarized messages get compressed into a chapter (`4-120`). The remaining `Trigger at - Summarize oldest` messages stay untouched word-for-word. |
| **Earliest scene-break size (min messages)** | `8` | Shown when **Seal early at scene breaks** is on. May seal early if a scene shift happens between this count and **Summarize oldest**. |
| **When should background extraction run?** | `Every Reply` | Choose `Window Only` (zero sidecar calls until the window fills), `Every Reply`, `Delay N Turns`, or `Manual Only`. |
| **Delay behind latest reply (turns)** | `2` | Shown in `Delay N Turns` mode. Waits *N* turns behind your newest reply so you can swipe freely before extraction runs (`1-20`). |
| **Seal early at scene breaks** | `true` | Cuts chapters cleanly between scenes instead of mid-dialogue. Turn off for strict fixed counts (such as exact `40 / 20`). |
| **Use Decision model** | `false` | Shown when **Seal early at scene breaks** or per-turn extraction (`Every Reply` / `Delay N Turns`) is active. Uses a ~50ms `decisions-v1` model (Jev / Mercury Decide) for scene-break detection and/or filler-turn skipping. |
| **Decision Connection / Model Override** | Default Decision connection | Optional dedicated Decision connection and model override when **Use Decision model** is enabled. |
| **Confidence floor** | `0.65` | Minimum classifier confidence required for Decision gates (`0.50-0.95`). |
| **Skip filler turns** | `true` | Shown in per-turn modes when **Use Decision model** is enabled. Skips full sidecar extraction on pure banter turns with no durable state change or verbatim anchor. |

### Memory Behavior

| Setting | Default | Description |
|---|---|---|
| **Only inject secrets when a knower is present** | `true` | Withholds unpinned active secrets whenever nobody in the current scene knows them, preventing accidental metagaming. |
| **Semantic memory search** | `true` | Uses `spindle.embeddings` (when granted) to boost long-range callback recall. |

### Advanced Tuning (Rollups, Cache & Model)

| Setting | Default | Description |
|---|---|---|
| **Chapters per Arc** | `5` | Number of unconsolidated chapters rolled into one Arc (`2-16`). |
| **Arcs per Volume** | `4` | Number of unconsolidated arcs rolled into one Volume (`2-12`). |
| **Active memory budget (tokens)** | `1400` | Maximum token budget for Zone B `<lumi_memory_context>` (`300-8000`). |
| **Messages after memory block** | `2` | Number of trailing verbatim messages placed *after* Zone B (`1-10`). Smaller values maximize KV cache hit rate. |
| **Active memory placement** | `Near end of chat (Best KV Cache)` | `late_tail` (best KV cache), `before_verbatim`, or `system_top`. |
| **Chronicle message role** | `system` | Message role for Zone A Volumes, Arcs, and Chapters (`system`, `assistant`, or `user`). |
| **Sidecar temperature** | `0.15` | Sampling temperature for extraction and summarization (`0-1.5`). |
| **Sidecar timeout (s)** | `90` | Wall-clock timeout per sidecar call (`15-300`). |
| **Auto-seal chapters** | `true` | Automatically seals chapters when window or scene thresholds are met. |
| **Auto-consolidate Arcs / Volumes** | `true` / `true` | Automatically consolidates older chapters into Arcs and older arcs into Volumes. |

---

## Permissions

| Permission | Why LumiMemory requests it | Without it |
|---|---|---|
| `interceptor` | Splices Zone A chronicle entries and injects Zone B recall into prompts | No prompt compression or memory injection |
| `generation` | Runs background sidecar extraction, chapter sealing, and arc/volume consolidation | Manual ledger editing works; no automatic sidecar calls |
| `chat_mutation` | Reads chat messages for fingerprint reconciliation and background analysis *(never deletes or edits your messages)* | Cannot read chat history for extraction or reconciliation |
| `chats` | Reads pinned chat connection metadata | Falls back to active connection profile |
| `ui_panels` | Registers the LumiMemory drawer tab, modals, and native multi-page Guide | No drawer UI |
| `decisions` | *(Optional)* Uses saved Decision models (`decisions-v1`) for ~50ms scene-break detection & filler-turn skipping | Cleanly uses full sidecar or fixed windows without Decision gating |
| `embeddings` | *(Optional)* Embeds active ledger items and queries for semantic callback recall | Cleanly falls back to entity-graph + centrality + lexical scoring |
| `world_books` | *(Optional)* Enables one-click **Export World Book** under Health | World Book export unavailable; core memory unaffected |
| `characters` / `personas` | *(Optional)* Identity metadata compatibility | Core memory unaffected |

---

## Privacy, portability & World Book export

- **Per-user storage:** Settings live at `global/settings.json` and per-chat timelines live at `memories/<chatId>.json` inside Lumiverse's isolated `userStorage`.
- **JSON Archives (`lumi_memory.archive.v1`):**
  - Importing into the **same chat** performs a full hash-reconciled restore.
  - Importing into a **different chat** automatically imports as a **sequel checkpoint** (locking imported chapters/arcs and promoting active reduced items so a sequel chat continues seamlessly from your story's end state).
- **World Book Export:** Under **Health -> Export World Book**, snapshot all active Volumes, Arcs, Chapters, and Verbatim Anchors into a standard Lumiverse lorebook at any time.

---

## Extension interoperability

| Endpoint | Direction | Purpose |
|---|---|---|
| `lumi_memory.cache_epoch.<chatId>` | Published | Signals planned prefix transitions (chapter seal / arc or volume consolidation) to **LumiCache**. |

---

## Troubleshooting

- **Sidecar extraction isn't running:** Verify the chat is **Activated**, not **Paused**, schedule isn't set to **Manual Only**, and `generation` + `chat_mutation` permissions are granted. Click **Test Sidecar** in **Settings** and inspect **Recent Sidecar Runs** under **Health**.
- **Clearing an error banner:** Click the `x` button on the error banner below the LumiMemory header to clear a resolved error state immediately.
- **Anthropic adaptive-thinking models:** Leave **Minimize Sidecar Thinking** enabled. If a model rejects `thinking.type.disabled`, LumiMemory automatically retries with low-effort adaptive thinking (`effort: "low"`) and caches that compatibility per model.
- **An active secret didn't inject:** Open **Preview -> Compute Live Preview** and check **Present Cast** and **Omitted Secrets**. When **Only inject secrets when a knower is present** is on, a secret is intentionally withheld until a character in **Known by** is present (or the secret is pinned).
- **Anthropic or strict providers complain about mid-chat system messages:** Open **Settings -> Advanced Tuning -> Chronicle message role** and switch from `system` to `assistant`.
- **Want to re-analyze after switching to a stronger sidecar model:** Use **Health -> Rebuild Unlocked**. All locked chapters, arcs, volumes, and manual overrides stay untouched while unlocked history is cleanly re-extracted.

---

## Development & 200-turn replay benchmark

```sh
bun install
bun run typecheck   # tsc --noEmit (strict)
bun run test        # vitest run (unit tests + 200-turn replay benchmark)
bun run build       # esbuild -> dist/backend.js + dist/frontend.js
bun run verify      # typecheck + test + build
```

The test suite (`src/engine.test.ts`, `src/compiler.test.ts`, `src/controller.test.ts`, `src/decisions.test.ts` - 16 tests total) includes a deterministic **200-turn replay benchmark** that verifies:
- **100%** prior-prefix preservation across non-seal turns (`late_tail` KV cache stability)
- **>80%** token compression over raw history across multi-Arc rollups
- **100%** verbatim recall of a 150+ turn-old Chekhov's gun anchor and open thread
- **0%** epistemic secret leakage when knowers are absent from the scene
- Chronological flushing of Volumes, Arcs, and Chapters when the host clips older turns
- Decision model (`decisions-v1`) scene-break detection, filler-turn gating, and verbatim-anchor protection
- Clean swipe/edit rollback and chat-fork inheritance with zero ghost facts

---

## License

LumiMemory is provided under the **Lumiverse Community License 2.2**. See [`LICENSE.md`](./LICENSE.md) for the complete terms.
