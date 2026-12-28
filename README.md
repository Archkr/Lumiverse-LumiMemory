# LumiMemory

**Cache-native, event-sourced long-term memory & chronicle engine for [Lumiverse](https://lumiverse.chat).**

LumiMemory is a preset-agnostic Spindle extension built to solve the core failure modes of classic worldbook-memory systems: KV prompt cache busting, mutable Codex telephone-game drift, recency/length eviction of Chekhov's guns, mid-scene window slicing, secret metagaming leakage, and ghost facts after swipes or forks.

---

## Architecture

### 1. Two-Zone Cache-Native Prompt Compiler
- **Zone A — Prefix-Stable Splice-in-Place:** Sealed **Arcs** and **Chapters** replace their covered chat-history messages (`sourceMessageId`) in place at their exact chronological position without modifying or hiding messages in your database. Once sealed, their rendered text is byte-immutable across turns—preserving your KV prompt cache.
- **Zone B — Dynamic Late-Context Tail:** Scene-scoped **Verbatim Anchors**, **Epistemic Secrets**, **Open Threads**, **Active Relations**, and **Ranked Facts** are injected right before the last *K* verbatim turns (`late_tail` by default). Because Zone B sits near the end of the prompt, ~85–95% of your prompt prefix stays KV-cached on normal turns **without** forcing Codex categories to become permanent constant bloat or disabling timelines, threads, and relations.

### 2. Event-Sourced Ledger (`state = reduce(events)`)
- Instead of asking an LLM to rewrite mutable prose blobs, a non-blocking background sidecar emits reconciled delta events (`add_fact`, `supersede_fact`, `retract_fact`, `open_thread`, `resolve_thread`, `set_secret`, `reveal_secret`, `set_relation`, `add_anchor`, `scene_shift`).
- Current state is computed deterministically by a pure reducer over valid events plus user manual overrides/locks.
- Retention is scored by **pinned status, present-cast overlap, open-thread graph centrality, lexical match, and optional semantic embeddings**—never evicting long-dormant unresolved plot hooks just because they haven't been edited recently.

### 3. Scene-Boundary Chapters, Arc Consolidation & Verbatim Anchors
- Chapters automatically seal on detected `scene_shift` boundaries inside `[minChapterMessages, maxChapterMessages]` behind your verbatim tail, summarizing **narrative deltas only** against prior chronicle context.
- **Verbatim Anchors** (exact vows, nicknames, physical injuries, distinctive items, Chekhov's-gun hooks) are tracked separately and survive **Chapter → Arc** rollups completely unmodified until resolved.

### 4. Epistemic Secret Isolation
- Secrets track `knownBy`, `concealedFrom`, and `falseBeliefs`.
- With **Strict Epistemic Isolation** enabled, secrets whose knowers are absent from the active scene are omitted from the prompt completely; when a knower is present, secrets render with explicit knowledge boundaries.

### 5. Hash-Pinned Swipes, Edits & Chat Forks
- Every event and chapter is pinned to originating message IDs and content fingerprints. Swiping, editing, or deleting a message automatically prunes only invalidated downstream state—zero ghost facts.
- Forking a chat (`CHAT_FORKED`) automatically clones and remaps inherited events, chapters, arcs, and anchors into the new branch.

### 6. Composable Interop & Portability
- Publishes `lumi_memory.state.current` (`lumi_state.v1`) and optionally reads scene presence from `LumiState` / `LumiMind`.
- Optional semantic boost via Lumiverse's `spindle.embeddings` API (degrades cleanly when disabled or unavailable).
- Exports/imports full or checkpoint JSON archives, and includes one-click **Export to World Book** for interoperability with standard Lumiverse lorebooks.

---

## Development

```sh
bun install
bun run typecheck   # tsc --noEmit
bun run test        # vitest run (includes 200-turn replay benchmark)
bun run build       # dist/backend.js + dist/frontend.js
bun run verify      # typecheck + test + build
```
