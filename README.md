<div align="center">

# LumiMemory

**Cache-native, event-sourced long-term memory & chronicle engine for Lumiverse.**

[![Version](https://img.shields.io/badge/version-1.0.0-8b7cf6)](./spindle.json)
[![Lumiverse](https://img.shields.io/badge/Lumiverse-%E2%89%A5%201.1.6-d4a35a)](https://github.com/prolix-oc/Lumiverse)
[![Status](https://img.shields.io/badge/status-stable-6f9f78)](https://github.com/Archkr/Lumiverse-LumiMemory)

*Compress thousands of turns without busting your KV cache, losing Chekhov's guns, or leaking secrets.*

</div>

LumiMemory is a preset-agnostic long-term memory extension for [Lumiverse](https://lumiverse.chat). It pairs **prefix-stable, splice-in-place delta chronicles** (**Chapters → Arcs → Volumes**) with an **event-sourced structured ledger** injected cleanly at the tail of your prompt—keeping KV prompt caches warm while tracking facts, open threads, relationships, immutable verbatim anchors, and per-character secrets.

It requires no special prose preset, never mutates or deletes your original chat messages, and runs zero blocking LLM calls during normal replies.

> **Privacy note:** LumiMemory stores per-chat chronicles and ledgers in Lumiverse's per-user extension storage (`userStorage`) as ordinary JSON. Background analysis sends chat excerpts to the sidecar connection you configure.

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

---

## At a glance

| Feature | What it does |
|---|---|
| **Two-Zone KV Cache Compiler** | Splices immutable **Volumes / Arcs / Chapters** into the cached prefix (**Zone A**) and places dynamic scene recall near the end (**Zone B**), preserving ~85–95% prefix KV cache hits on normal turns without disabling dynamic tracking. |
| **Three-Tier Delta Compression** | Compresses older turns into **Chapters → Arcs → Volumes** recording only narrative deltas against prior chronicle context—never wasting tokens re-explaining established lore. |
| **Scene-Boundary Sealing** | Detects `scene_shift` boundaries (location, time, cast changes) inside `[min, max]` chapter bounds instead of slicing mid-dialogue. |
| **Immutable Verbatim Anchors** | Exact vows, nicknames, injuries, distinctive items, and hooks survive Chapter → Arc → Volume consolidation untouched until explicitly resolved. |
| **Event-Sourced Ledger** | Appends typed delta events (`add`, `supersede`, `retract`, `open`, `resolve`, `abandon`, `reveal`) and folds them via a pure deterministic reducer (`state = reduce(events)`), avoiding mutable prose drift. |
| **Centrality-Based Retention** | Scores recall by pinned status, present-cast overlap, open-thread graph centrality, lexical match, and optional semantic embeddings—never evicting rare Chekhov's guns for being old or short. |
| **Strict Epistemic Secrets** | Tracks `knownBy`, `concealedFrom`, and `falseBeliefs`. Omits secrets completely when no knower is present in the scene, preventing omniscient LLM leakage. |
| **Host-Clipped History Safe** | Flushes sealed Volumes, Arcs, and Chapters in exact chronological order even when Lumiverse clips older messages on small context windows. |
| **Hash-Pinned Swipes & Forks** | Anchors every event and chapter to message IDs + content fingerprints. Swipes, edits, deletions, and `CHAT_FORKED` branches stay cleanly synchronized with zero ghost facts. |
| **Zero Blocking Calls** | Prompt interception is purely local and fast; sidecar extraction, sealing, and consolidation run asynchronously after replies finish. |
| **Decision Model Gating** | Optional native `decisions-v1` (Jev / Mercury Decide) integration detects clean scene breaks in ~50ms (even in **Window Only** mode) and skips full LLM extraction on filler/banter turns while never skipping verbatim anchors. |
| **Native Multi-Page Guide** | Ships a searchable 6-page contextual guide rendered directly in Lumiverse's native Guide viewer. |
| **Composable & Portable** | Publishes `lumi_state.v1` (`lumi_memory.state.current`), notifies **LumiCache** (`cache_epoch.<chatId>`), imports/exports JSON archives, and exports snapshots to standard Lumiverse World Books. |

---

## Why LumiMemory

Long-running roleplay memory systems tend to fail in six predictable ways:

| Common failure mode | How LumiMemory prevents it |
|---|---|
| **Prefix KV cache busting** | Dynamic state is injected in **Zone B** (late tail) rather than mutating the top of the prompt or forcing Codex categories to become permanent constant bloat. |
| **Telephone-game Codex drift** | Instead of rewriting freeform prose records every batch, the sidecar emits typed delta events reduced deterministically alongside locked manual edits. |
| **Chekhov's-gun eviction** | Retention never drops "least-updated" or short records; open threads, active anchors, and high-centrality facts stay protected across hundreds of turns. |
| **Sterilized summaries** | Exact wording, vows, injuries, nicknames, and key items live in **Verbatim Anchors** that are never re-summarized during Arc/Volume rollups. |
| **Omniscient secret leakage** | Secrets are partitioned by `knownBy` / `concealedFrom` / `falseBeliefs` and withheld completely when no knower is in the current scene. |
| **Ghost facts after swipes/forks** | Every event and chapter stores message content hashes; editing or swiping a turn automatically prunes only invalidated downstream state. |

---

## How it works

```mermaid
flowchart TD
    A[Completed assistant turn] --> B[Hash-pinned transcript reconciliation]
    B --> C[Async sidecar: reconciled delta events]
    C --> D["Deterministic reducer: state = reduce(events, overrides)"]
    D --> E{Scene boundary or cap behind verbatim tail?}
    E -- Yes --> F[Seal delta Chapter → consolidate Arc → Volume]
    E -- No --> G[Persist ledger & refresh optional embeddings]
    F --> G
    G --> H[Publish lumi_state.v1 & LumiCache epoch]

    I[Next generation starts] --> J[Zone A: Splice immutable Volumes/Arcs/Chapters in place]
    J --> K[Zone B: Inject scene-scoped Anchors, Secrets, Threads, Relations & Facts at late tail]
    K --> L[Send prompt with Prompt Breakdown attribution & KV telemetry]
```

1. **You activate a chat.** New chats stay inactive by default (unless **Auto-activate** is enabled in Settings).
2. **Non-blocking background sync runs after replies land.** LumiMemory reconciles message fingerprints, extracts reconciled delta events in batches, and seals chapters at natural `scene_shift` boundaries behind your verbatim tail.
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
| Optional permissions | `chats`, `characters`, `personas`, `ui_panels`, `embeddings`, `world_books` |
| Sidecar connection | Any saved Lumiverse connection (dedicated profile or active chat fallback) |
| Build output | Committed `dist/backend.js` and `dist/frontend.js` |

LumiMemory degrades gracefully by capability: semantic embeddings, LumiState interop, and World Book export are completely optional and never block core memory or normal chat.

---

## Installation

### Install from GitHub

```text
1. Copy:    https://github.com/Archkr/Lumiverse-LumiMemory
2. Open:    Lumiverse → Extensions → Install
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
| 3 | Click **Configure Sidecar Settings** and select a fast, JSON-capable connection | Settings |
| 4 | Click **Test Sidecar Connection** to confirm structured output works | Settings |
| 5 | Return to the activation screen and click **Activate on This Chat** | Chronicle |
| 6 | Chat normally — sidecar extraction & chapter sealing run asynchronously after replies | Chronicle / Ledger |
| 7 | Open **Preview → Compute Live Preview** (or Lumiverse's Prompt Breakdown) to inspect Zone A + Zone B | Preview |

---

## The drawer & built-in Guide

Click the **Guide** button in the LumiMemory drawer header at any time to open the searchable multi-page documentation directly inside Lumiverse's native Guide viewer.

<details open>
<summary><b>Chronicle</b> &mdash; live cache/compression KPIs, active scene, anchors, and timeline</summary>

- Live KPI strip showing **KV Cache Hit Rate**, **Compression Ratio**, **Active Anchors / Open Threads**, and **Pending Messages**.
- **Active Scene** card (location, time cue, present cast, mood) with one-click manual editing.
- **Verbatim Anchors** list (`vow`, `nickname`, `injury`, `item`, `hook`, `quote`) with `+ Anchor`, Pin, Resolve, and Edit actions.
- **Chronicle (Zone A)** list displaying sealed **Volumes**, **Arcs**, and **Chapters** with token savings (`raw → compressed`), seal reason badges (`Scene Break` / `window_cap` / `manual`), manual **Seal Chapter** / **Consolidate Arc** triggers, inline editing, locking, and unpacking.

</details>

<details>
<summary><b>Ledger</b> &mdash; searchable Facts, Threads, Epistemic Secrets &amp; Relations</summary>

- Sub-tabs for **Facts**, **Threads**, **Secrets**, and **Relations** with live text filtering and a **Show Closed** toggle.
- Full CRUD modals to add, edit, pin, lock, resolve, reopen, reveal, or delete entries.
- **Secrets** render an **Epistemic Guard** card displaying **Known by**, **Hidden from**, and **False beliefs** clearly.
- Source provenance tags (`msg #14`) show where each entry originated.

</details>

<details>
<summary><b>Preview</b> &mdash; Two-Zone Prompt &amp; Cache Inspector</summary>

- Computes the exact outgoing **Zone A** (spliced Volumes, Arcs, Chapters) and **Zone B** (`<lumi_memory_context>`) blocks on demand.
- Reports **Prefix Cacheable %**, **Compression %**, **Dynamic Placement**, **Dynamic Token Cost**, **Present Cast**, and **Omitted Secrets** (confirming strict epistemic filtering).

</details>

<details>
<summary><b>Health</b> &mdash; Update policy, KV Cache telemetry, sidecar logs &amp; portability</summary>

- Switch per-chat auto-update mode between **Immediate**, **Lagged**, **Windowed** (zero sidecar calls until a full chapter window accumulates, e.g., trigger at 40 messages → extract & seal the oldest 20), and **Manual**.
- Inspect the **KV Cache Telemetry** turn-by-turn log (`cache_hit`, `chapter_sealed`, `arc_consolidated`, `volume_consolidated`, `cold_start`).
- Inspect **Recent Sidecar Runs** (operation, latency, structured source `tool` / `content_json` / `reasoning_json`, model, input tokens, and errors).
- **Export JSON** / **Import JSON** (matching-chat restore or sequel checkpoint), **Export to World Book**, **Rebuild Unlocked**, or **Deactivate**.

</details>

<details>
<summary><b>Settings</b> &mdash; sidecar model, compression windows, cache &amp; interop controls</summary>

- Configure sidecar connection, model override, temperature, timeout, RPM pacing, and `reasoning: off`.
- Tune verbatim tail size, chapter min/max bounds, chapters per arc, arcs per volume, spliced chronicle role, late-tail depth *K*, dynamic token budget, strict epistemic isolation, semantic embedding boost, and LumiState interop.

</details>

---

## Chronicle tiers & Verbatim Anchors

| Tier | Trigger | Role in prompt |
|---|---|---|
| **Verbatim Tail** | Last `verbatimTailMessages` turns (default: `8`) | Sent word-for-word to preserve immediate voice, micro-actions, and dialogue flow. |
| **Chapter** | `scene_shift` inside `[minChapterMessages, maxChapterMessages]`, or `maxChapterMessages` cap | Spliced in place as a dense **delta summary** (only new developments since prior chapters). |
| **Arc** | Every `chaptersPerArc` sealed chapters (default: `5`) | Consolidates oldest chapters into one compact Arc while keeping active anchors untouched. |
| **Volume** | Every `arcsPerVolume` sealed arcs (default: `4`) | Consolidates oldest arcs for marathon 1,000+ turn campaigns while keeping active anchors untouched. |
| **Verbatim Anchor** | Extracted on vows, nicknames, injuries, distinctive objects, hooks, or added manually | Stored outside prose rollups and injected verbatim in Zone B until explicitly resolved. |

Even if Lumiverse clips older chat turns to fit a small context window, LumiMemory tracks every chronicle entry's `[startMessageIndex, endMessageIndex]` range and flushes all earlier Volumes, Arcs, and Chapters in exact chronological order right before the first surviving history turn.

---

## Epistemic secret isolation

Each secret tracks three explicit sets:
- **Known by:** characters who actually know the truth.
- **Concealed from:** characters who must not act on it.
- **False beliefs:** specific misconceptions held by unaware characters.

**Example:** Suppose *Vesper poisoned the duke's wine* (`knownBy: [Vesper]`, `concealedFrom: [Rowan, Elara]`, `falseBeliefs: [Rowan: "The duke caught a winter fever"]`):
- **When only Rowan and Elara are in the scene:** With **Strict Epistemic Isolation** enabled, the secret is **completely omitted** from `<lumi_memory_context>` (0% leakage risk).
- **When Vesper enters the scene:** The secret is injected with an explicit boundary guardrail:
  ```text
  Epistemic Boundaries (characters who do NOT know a secret MUST NOT act on it):
  - Vesper poisoned the duke's wine cellar. (Known by: Vesper | Concealed from: Rowan, Elara | False beliefs: Rowan believes "The duke caught a winter fever")
  ```

---

## Two-zone KV cache architecture

```text
[ System Prompt & Character Card ]     ──┐
[ Zone A: Volume 1 (byte-immutable) ]    │
[ Zone A: Arc 5    (byte-immutable) ]    ├─► Cached Prefix (byte-identical across normal turns!)
[ Zone A: Chap 21  (byte-immutable) ]    │
[ Older Verbatim Turns (N-8 .. N-3) ]  ──┘
[ Zone B: <lumi_memory_context> ]      ──► Dynamic Late-Tail (re-evaluated per scene, ~1-2% of prompt)
[ Latest K Verbatim Turns (N-2 .. N) ] ──► New turn suffix
```

- **Why this beats constant Codex blocks:** Putting dynamic state at the top of the prompt busts KV caches whenever a single fact changes—or forces disabling dynamic Timelines, Threads, and Relations just to stay cache-friendly. Putting Zone B at `late_tail` (depth *K*, default `2`) keeps the entire prefix before Zone B byte-identical on every non-seal turn while keeping every dynamic feature fully active.
- **Anthropic / strict-role compatibility:** Set **Spliced Chronicle Role** to `assistant` if your provider merges or rejects mid-conversation `system` messages.
- **LumiCache awareness:** Whenever a planned chapter seal, arc consolidation, or volume consolidation occurs, LumiMemory publishes `cache_epoch.<chatId>` via `spindle.rpcPool` so **LumiCache** recognizes the transition as an intentional rollup window.

---

## Timeline provenance, swipes & forks

- Every extracted event stores `{ messageId, messageIndex, contentHash, excerpt }`.
- Every sealed chapter stores `sourceMessageIds` and per-message `sourceFingerprints`.
- When you **swipe**, **edit**, or **delete** an earlier message:
  1. `reconcileTimelineWithTranscript` detects the exact hash mismatch.
  2. Any event tied to the modified/deleted message is pruned immediately.
  3. Any unlocked chapter covering that message (and any unlocked parent arc/volume) is unpacked/invalidated so the modified turn re-enters the pending queue cleanly.
  4. The reduced ledger is recomputed deterministically from surviving events + manual overrides—**zero ghost facts**.
- When you **fork a chat** (`CHAT_FORKED`), LumiMemory automatically clones and remaps every event, chapter, arc, and volume inside the shared pre-fork prefix into the new chat ID while dropping all post-fork events.

---

## Settings reference

| Setting | Default | Description |
|---|---|---|
| **Connection Profile** | Active / chat connection | Dedicated Lumiverse LLM connection for background sidecar calls. |
| **Model Override** | *(blank)* | Optional model ID override for the chosen sidecar connection. |
| **Temperature** | `0.15` | Sampling temperature for extraction and summarization (`0–1.5`). |
| **Timeout (s)** | `90` | Wall-clock timeout per sidecar call (`15–300`). |
| **Disable Sidecar Reasoning** | `true` | Passes `reasoning: { source: "off" }` for fast, low-cost extraction calls. |
| **Dynamic Ledger Placement** | `late_tail` | `late_tail` (best KV cache), `before_verbatim`, or `system_top`. |
| **Verbatim Tail (msgs)** | `8` | Minimum number of recent messages kept completely uncompressed (`2–80`). |
| **Late-Tail Depth K** | `2` | Number of trailing verbatim messages placed *after* Zone B (`1–10`). |
| **Min / Max Chapter (msgs)** | `8` / `16` | Scene-boundary sealing window behind the verbatim tail (`4–80` / `4–120`). Set equal (e.g., `20` / `20`) for exact fixed-size chapters. |
| **Seal on Scene Shifts** | `true` | Seals early on `scene_shift` inside Min–Max; turn off for strict fixed-size windows. |
| **Chapters per Arc** | `5` | Number of unconsolidated chapters rolled into one Arc (`2–16`). |
| **Arcs per Volume** | `4` | Number of unconsolidated arcs rolled into one Volume (`2–12`). |
| **Dynamic Token Budget** | `1400` | Maximum token budget for Zone B `<lumi_memory_context>` (`300–8000`). |
| **Spliced Chronicle Role** | `system` | Message role for Zone A Volumes/Arcs/Chapters (`system`, `assistant`, or `user`). |
| **Strict Epistemic Isolation** | `true` | Omits unpinned active secrets when no knower is present in the scene. |
| **Semantic Embedding Boost** | `true` | Uses `spindle.embeddings` (when granted) to boost long-range callback recall. |
| **LumiState / LumiMind Interop** | `true` | Publishes `lumi_state.v1` and reads present cast from companion extensions. |
| **Auto-Seal Chapters** | `true` | Automatically seals chapters when scene/window thresholds are met. |
| **Auto-Consolidate Arcs / Volumes** | `true` / `true` | Automatically consolidates older chapters into Arcs and older arcs into Volumes. |

---

## Permissions

| Permission | Why LumiMemory requests it | Without it |
|---|---|---|
| `interceptor` | Splices Zone A chronicle entries and injects Zone B recall into prompts | No prompt compression or memory injection |
| `generation` | Runs background sidecar extraction, chapter sealing, and arc/volume consolidation | Manual ledger editing works; no automatic sidecar calls |
| `chat_mutation` | Reads chat messages for fingerprint reconciliation and background analysis *(never deletes or edits your messages)* | Cannot read chat history for extraction or reconciliation |
| `chats` | Reads pinned chat connection metadata | Falls back to active connection profile |
| `ui_panels` | Registers the LumiMemory drawer tab, modals, and native multi-page Guide | No drawer UI |
| `decisions` | *(Optional)* Uses saved Decision models (`decisions-v1`) for ~50ms scene-break detection & filler-turn skipping | Cleanly uses full sidecar / fixed windows without Decision gating |
| `embeddings` | *(Optional)* Embeds active ledger items and queries for semantic callback recall | Cleanly falls back to entity-graph + centrality + lexical scoring |
| `world_books` | *(Optional)* Enables one-click **Export to World Book** under Health | World Book export unavailable; core memory unaffected |
| `characters` / `personas` | *(Optional)* Identity metadata compatibility | Core memory unaffected |

---

## Privacy, portability & World Book export

- **Per-user storage:** Settings live at `global/settings.json` and per-chat timelines live at `memories/<chatId>.json` inside Lumiverse's isolated `userStorage`.
- **JSON Archives (`lumi_memory.archive.v1`):**
  - Importing into the **same chat** performs a full hash-reconciled restore.
  - Importing into a **different chat** automatically imports as a **sequel checkpoint** (locking imported chapters/arcs and promoting active reduced items so a sequel chat continues seamlessly from your story's end state).
- **World Book Export:** Under **Health → Export to World Book**, snapshot all active Volumes, Arcs, Chapters, and Verbatim Anchors into a standard Lumiverse lorebook at any time.

---

## Extension interoperability

LumiMemory participates cleanly in Lumiverse's shared RPC pool:

| Endpoint | Direction | Purpose |
|---|---|---|
| `lumi_memory.contract.v1` | Published | Advertises `lumi_state.v1` contract and extension capabilities. |
| `lumi_memory.state.current` | Published | Exposes active scene location, time cue, present cast, and open threads (`lumi_state.snapshot.v1`). |
| `lumi_memory.cache_epoch.<chatId>` | Published | Signals planned prefix transitions (chapter seal / arc or volume consolidation) to **LumiCache**. |
| `lumi_state.state.current` / `lumi_mind.state.current` | Consumed *(optional)* | Enriches present-cast detection for epistemic secret filtering and 1-hop recall without extra LLM calls. |

---

## Troubleshooting

- **Sidecar extraction isn't running:** Verify the chat is **Activated**, not **Paused**, update mode isn't set to **Manual**, and `generation` + `chat_mutation` permissions are granted. Click **Test Sidecar Connection** in **Settings** and inspect **Recent Sidecar Runs** under **Health**.
- **An active secret didn't inject:** Open **Preview → Compute Live Preview** and check **Present Cast** and **Omitted Secrets**. In **Strict Epistemic Isolation** mode, a secret is intentionally withheld until a character in **Known by** is present (or the secret is pinned).
- **Anthropic or strict providers complain about mid-chat system messages:** Change **Settings → Spliced Chronicle Role** from `system` to `assistant`.
- **Want to re-analyze after switching to a stronger sidecar model:** Use **Health → Rebuild Unlocked**. All locked chapters/arcs/volumes and manual overrides stay untouched while unlocked history is cleanly re-extracted.

---

## Development & 200-turn replay benchmark

```sh
bun install
bun run typecheck   # tsc --noEmit (strict)
bun run test        # vitest run (unit tests + 200-turn replay benchmark)
bun run build       # esbuild -> dist/backend.js + dist/frontend.js
bun run verify      # typecheck + test + build
```

The test suite (`src/engine.test.ts`, `src/compiler.test.ts`, `src/controller.test.ts`) includes a deterministic **200-turn replay benchmark** that verifies:
- **100%** prior-prefix preservation across non-seal turns (`late_tail` KV cache stability)
- **>80%** token compression over raw history across multi-Arc rollups
- **100%** verbatim recall of a 150+ turn-old Chekhov's gun anchor and open thread
- **0%** epistemic secret leakage when knowers are absent from the scene
- Chronological flushing of Volumes, Arcs, and Chapters when the host clips older turns
- Clean swipe/edit rollback and chat-fork inheritance with zero ghost facts
