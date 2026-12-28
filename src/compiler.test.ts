import type { LlmMessageDTO } from "lumiverse-spindle-types";
import { describe, expect, it } from "vitest";
import { buildArcRecord, buildChapterRecord, buildVolumeRecord, selectArcCandidate, selectSealCandidate, selectVolumeCandidate } from "./chapters";
import { compilePrompt } from "./compiler";
import {
  createTimeline,
  DEFAULT_SETTINGS,
  messageContentHash,
  reconcileTimelineWithTranscript,
  recordCacheTurn,
  reduceLedger,
} from "./engine";
import type { ChatMessageLike, LedgerEvent } from "./types";

function makeLlmHistory(msgs: ChatMessageLike[]): LlmMessageDTO[] {
  return [
    { role: "system", content: "You are a skilled narrative roleplay partner. Maintain consistent world continuity and voice across long arcs." },
    { role: "system", content: "[Character Card: Elara Voss — archivist of the Sunken Library, sharp-tongued, loyal to her brother.]" },
    ...msgs.map((m) => ({
      role: m.role,
      name: m.name,
      content: m.content,
      __isChatHistory: true,
      sourceMessageId: m.id,
      sourceIndexInChat: m.index_in_chat ?? 0,
    })),
  ];
}

describe("Two-Zone Cache-Native Prompt Compiler & Epistemic Isolation", () => {
  it("enforces strict epistemic isolation so secrets never leak when no knower is present", () => {
    const timeline = createTimeline("chat-epistemic");
    timeline.active = true;
    const m0: ChatMessageLike = { id: "m0", index_in_chat: 0, role: "assistant", name: "Vesper", content: "Vesper secretly poisoned the duke's wine." };
    const m1: ChatMessageLike = { id: "m1", index_in_chat: 1, role: "user", name: "Rowan", content: "Rowan chats peacefully with Elara in the garden." };

    timeline.events.push(
      {
        id: "s1",
        kind: "set_secret",
        targetId: null,
        timestamp: 1000,
        evidence: { messageId: "m0", messageIndex: 0, contentHash: messageContentHash(m0), excerpt: "poisoned the duke's wine" },
        payload: {
          id: "sec-poison",
          summary: "Vesper poisoned the duke's wine cellar.",
          knownBy: ["Vesper"],
          concealedFrom: ["Rowan", "Elara"],
          falseBeliefs: [{ actor: "Rowan", belief: "The duke merely caught a winter fever" }],
        },
      },
      {
        id: "sc1",
        kind: "scene_shift",
        targetId: null,
        timestamp: 1001,
        evidence: { messageId: "m1", messageIndex: 1, contentHash: messageContentHash(m1), excerpt: "garden" },
        payload: { location: "Rose Garden", timeCue: "Morning", presentCast: ["Rowan", "Elara"] },
      },
    );
    timeline.reduced = reduceLedger(timeline);

    // Scene 1: Only Rowan and Elara present (Vesper is absent). Secret MUST be omitted!
    const outAbsent = compilePrompt({
      messages: makeLlmHistory([m1]),
      timeline,
      settings: { ...DEFAULT_SETTINGS, epistemicStrictMode: true },
    });
    expect(outAbsent.preview.recallDebug.omittedSecretCount).toBe(1);
    expect(outAbsent.preview.dynamicBlock ?? "").not.toContain("poisoned the duke");

    // Scene 2: Vesper enters the room. Secret is injected WITH explicit epistemic guardrails!
    const outPresent = compilePrompt({
      messages: makeLlmHistory([m1]),
      timeline,
      settings: { ...DEFAULT_SETTINGS, epistemicStrictMode: true },
      externalPresentCast: ["Rowan", "Elara", "Vesper"],
    });
    expect(outPresent.preview.recallDebug.omittedSecretCount).toBe(0);
    expect(outPresent.preview.dynamicBlock).toContain("poisoned the duke");
    expect(outPresent.preview.dynamicBlock).toContain("Known by: Vesper");
    expect(outPresent.preview.dynamicBlock).toContain("Concealed from: Rowan, Elara");
    expect(outPresent.preview.dynamicBlock).toContain('Rowan believes "The duke merely caught a winter fever"');
  });

  it("preserves non-chat-history depth blocks and reports accurate Prompt Breakdown indices", () => {
    const timeline = createTimeline("chat-breakdown");
    timeline.active = true;
    const msgs: ChatMessageLike[] = Array.from({ length: 12 }, (_, i) => ({
      id: `m${i}`,
      index_in_chat: i,
      role: i % 2 === 0 ? "user" : "assistant",
      name: i % 2 === 0 ? "Rowan" : "Elara",
      content: `Turn ${i}: story content about the iron compass.`,
    }));

    const cand = selectSealCandidate(timeline, msgs, { ...DEFAULT_SETTINGS, minChapterMessages: 4, maxChapterMessages: 6, verbatimTailMessages: 4 });
    expect(cand).not.toBeNull();
    timeline.chapters.push(
      buildChapterRecord({
        timeline,
        candidate: cand!,
        title: "Iron Compass",
        deltaSummary: "Rowan and Elara found the iron compass.",
        entities: ["Rowan", "Elara"],
      }),
    );
    timeline.events.push({
      id: "ev-f1",
      kind: "add_fact",
      targetId: null,
      timestamp: 2000,
      evidence: { messageId: "m0", messageIndex: 0, contentHash: messageContentHash(msgs[0]), excerpt: "iron compass" },
      payload: { id: "fact-compass", text: "The iron compass points toward buried salt veins.", category: "object", entities: ["iron compass", "Rowan"] },
    });
    timeline.reduced = reduceLedger(timeline);

    const rawPrompt: LlmMessageDTO[] = [
      { role: "system", content: "System Prompt" },
      ...msgs.slice(0, 8).map((m) => ({ role: m.role, name: m.name, content: m.content, __isChatHistory: true, sourceMessageId: m.id })),
      { role: "system", content: "[Author's Note: Keep tension tight.]" }, // Non-history depth injection!
      ...msgs.slice(8).map((m) => ({ role: m.role, name: m.name, content: m.content, __isChatHistory: true, sourceMessageId: m.id })),
    ];

    const compiled = compilePrompt({ messages: rawPrompt, timeline, settings: DEFAULT_SETTINGS });
    // Author's Note must survive untouched!
    expect(compiled.messages.some((m) => m.content === "[Author's Note: Keep tension tight.]")).toBe(true);
    // Every breakdown entry must point to the exact matching injected system message.
    expect(compiled.breakdown.length).toBeGreaterThanOrEqual(2);
    for (const entry of compiled.breakdown) {
      const target = compiled.messages[entry.messageIndex];
      expect(target).toBeDefined();
      expect(target.role).toBe("system");
    }
  });

  it("200-Turn Replay Benchmark: high KV cache hit rate, compression, 150-turn Chekhov's gun recall, zero secret leakage, and clean swipe rollback", () => {
    const timeline = createTimeline("bench-200");
    timeline.active = true;
    const settings = {
      ...DEFAULT_SETTINGS,
      verbatimTailMessages: 8,
      minChapterMessages: 8,
      maxChapterMessages: 12,
      chaptersPerArc: 4,
      lateTailDepth: 2,
      epistemicStrictMode: true,
    };

    const transcript: ChatMessageLike[] = [];
    let prevHashes: string[] | null = null;
    let prevTokens: number[] | null = null;
    let prevBoundary: number | null = null;
    let sealedSinceLastCompile = false;
    let normalTurnCount = 0;
    let normalTurnCacheHits = 0;
    let normalTurnPrefixRatioSum = 0;
    let leakedSecretTurns = 0;

    for (let turn = 0; turn < 200; turn += 1) {
      const role: "user" | "assistant" = turn % 2 === 0 ? "user" : "assistant";
      const speaker = role === "user" ? "Rowan" : "Elara";
      const proseFiller =
        "The lantern light flickered across the rain-slicked cobbles as footsteps echoed down the narrow archway, carrying the damp scent of river fog and old parchment through the district. ".repeat(
          3,
        );
      const isChekhovTurn = turn === 12;
      const isChekhovCallback = turn === 188;
      const isSecretTurn = turn === 24;
      const content = isChekhovTurn
        ? `${proseFiller} Elara presses a cracked silver thimble into Rowan's palm and whispers: "Three knocks on the south cistern if the guild comes."`
        : isChekhovCallback
          ? `${proseFiller} Rowan reaches into his coat pocket near the south cistern and remembers Elara's old warning.`
          : `${proseFiller} Turn ${turn}: ${speaker} navigates the city streets and weighs the next move.`;

      const msg: ChatMessageLike = {
        id: `t${turn}`,
        index_in_chat: turn,
        role,
        name: speaker,
        content,
      };
      transcript.push(msg);

      // Emit deterministic structured events simulating the background sidecar.
      const newEvents: LedgerEvent[] = [];
      if (isChekhovTurn) {
        newEvents.push(
          {
            id: "ev-chekhov-anchor",
            kind: "add_anchor",
            targetId: null,
            timestamp: 1000 + turn,
            evidence: { messageId: msg.id, messageIndex: turn, contentHash: messageContentHash(msg), excerpt: "Three knocks on the south cistern" },
            payload: {
              id: "anchor-cistern",
              kind: "vow",
              quote: "Three knocks on the south cistern if the guild comes.",
              note: "Silver thimble emergency signal from Elara",
              entities: ["Rowan", "Elara", "south cistern"],
            },
          },
          {
            id: "ev-chekhov-thread",
            kind: "open_thread",
            targetId: null,
            timestamp: 1001 + turn,
            evidence: { messageId: msg.id, messageIndex: turn, contentHash: messageContentHash(msg), excerpt: "silver thimble" },
            payload: {
              id: "thread-guild",
              title: "Guild pursuit at the south cistern",
              summary: "Elara gave Rowan a cracked silver thimble and the three-knocks signal.",
              urgency: "high",
              entities: ["Rowan", "Elara", "south cistern"],
            },
          },
        );
      }
      if (isSecretTurn) {
        newEvents.push({
          id: "ev-secret",
          kind: "set_secret",
          targetId: null,
          timestamp: 1000 + turn,
          evidence: { messageId: msg.id, messageIndex: turn, contentHash: messageContentHash(msg), excerpt: "Marquis" },
          payload: {
            id: "sec-marquis",
            summary: "Marquis Corvus secretly funds the assassin guild.",
            knownBy: ["Marquis Corvus"],
            concealedFrom: ["Rowan", "Elara"],
          },
        });
      }
      if (turn > 0 && turn % 10 === 0) {
        newEvents.push({
          id: `ev-shift-${turn}`,
          kind: "scene_shift",
          targetId: null,
          timestamp: 1000 + turn,
          evidence: { messageId: msg.id, messageIndex: turn, contentHash: messageContentHash(msg), excerpt: `District ${turn}` },
          payload: {
            location: `District ${Math.floor(turn / 10)}`,
            timeCue: `Day ${Math.floor(turn / 20) + 1}`,
            presentCast: ["Rowan", "Elara"],
          },
        });
      }

      if (newEvents.length > 0) {
        timeline.events.push(...newEvents);
        timeline.reduced = reduceLedger(timeline);
      }
      timeline.analyzedMessageHashes[msg.id] = messageContentHash(msg);

      // Seal chapter & consolidate arc on background cadence (before compiling next turn).
      const sealCand = selectSealCandidate(timeline, transcript, settings);
      if (sealCand) {
        sealedSinceLastCompile = true;
        timeline.chapters.push(
          buildChapterRecord({
            timeline,
            candidate: sealCand,
            title: `Beat ${timeline.chapters.length + 1}`,
            deltaSummary: `Rowan and Elara progressed through turns ${sealCand.startMessageIndex}-${sealCand.endMessageIndex}.`,
            entities: ["Rowan", "Elara"],
          }),
        );
      }
      const arcCand = selectArcCandidate(timeline, settings);
      if (arcCand) {
        sealedSinceLastCompile = true;
        timeline.arcs.push(
          buildArcRecord({
            timeline,
            candidate: arcCand,
            title: `Act ${timeline.arcs.length + 1}`,
            summary: `Consolidated chapters ${arcCand.chapters[0].number}-${arcCand.chapters[arcCand.chapters.length - 1].number}.`,
          }),
        );
      }

      // Compile outgoing prompt on assistant generation turns (every even user message).
      if (role === "user") {
        const compiled = compilePrompt({
          messages: makeLlmHistory(transcript),
          timeline,
          settings,
          previousCompiledMessageHashes: prevHashes,
          previousCompiledMessageTokens: prevTokens,
          previousPrefixBoundary: prevBoundary,
        });

        // Verify zero secret leakage while Marquis Corvus is absent!
        if ((compiled.preview.dynamicBlock ?? "").includes("assassin guild")) {
          leakedSecretTurns += 1;
        }

        // Verify 150+ turns later (turn 188), the turn-12 Chekhov's gun verbatim anchor is STILL recalled verbatim!
        if (isChekhovCallback) {
          expect(compiled.preview.dynamicBlock).toContain("Three knocks on the south cistern if the guild comes.");
          expect(compiled.preview.dynamicBlock).toContain("Guild pursuit at the south cistern");
        }

        const isCacheHit = Boolean(prevHashes && !sealedSinceLastCompile && compiled.previousPrefixPreserved);
        if (prevHashes && !sealedSinceLastCompile) {
          normalTurnCount += 1;
          if (isCacheHit) normalTurnCacheHits += 1;
          normalTurnPrefixRatioSum += compiled.exactCommonPrefixRatio;
        }

        recordCacheTurn(timeline, {
          prefixHash: compiled.preview.prefixHash,
          chronicleSignature: compiled.chronicleSignature,
          prefixChars: compiled.exactCommonPrefixChars,
          totalPromptChars: compiled.totalPromptChars,
          rawHistoryTokens: compiled.preview.rawHistoryTokens,
          compiledChronicleTokens: compiled.preview.compiledChronicleTokens,
          dynamicRecallTokens: compiled.preview.dynamicTokens,
          splicedArcCount: compiled.preview.splicedArcs.length,
          splicedChapterCount: compiled.preview.splicedChapters.length,
          verbatimMessageCount: transcript.length,
          reasonOverride: !prevHashes ? "cold_start" : isCacheHit ? "cache_hit" : "chapter_sealed",
        });

        prevHashes = compiled.compiledMessageHashes;
        prevTokens = compiled.compiledMessageTokens;
        prevBoundary = compiled.prefixBoundary;
        sealedSinceLastCompile = false;
      }
    }

    // Assertions over the full 200-turn simulation:
    expect(timeline.arcs.length).toBeGreaterThanOrEqual(4);
    expect(leakedSecretTurns).toBe(0);
    // 100% of non-seal turns preserve the ENTIRE prior cached prefix byte-for-byte!
    expect(normalTurnCacheHits / normalTurnCount).toBe(1);
    expect(normalTurnPrefixRatioSum / normalTurnCount).toBeGreaterThan(0.65);
    expect(timeline.cache.lastTurn!.compressionRatio).toBeGreaterThan(0.8);

    // Mid-story swipe rollback check on the final turn:
    const swipedTranscript = transcript.map((m) =>
      m.id === "t199" ? { ...m, content: "Swiped final turn with a totally new outcome." } : m,
    );
    const swipeReport = reconcileTimelineWithTranscript(timeline, swipedTranscript);
    expect(swipeReport.pendingMessages.map((m) => m.id)).toEqual(["t199"]);
  });

  it("flushes sealed Volumes, Arcs, and Chapters in chronological order even when the host clips older history", () => {
    const timeline = createTimeline("chat-clipped");
    timeline.active = true;
    const settings = { ...DEFAULT_SETTINGS, chronicleRole: "assistant" as const, minChapterMessages: 4, maxChapterMessages: 4, verbatimTailMessages: 2, chaptersPerArc: 2, arcsPerVolume: 2 };
    const msgs: ChatMessageLike[] = Array.from({ length: 24 }, (_, i) => ({
      id: `m${i}`,
      index_in_chat: i,
      role: i % 2 === 0 ? "user" : "assistant",
      name: i % 2 === 0 ? "Rowan" : "Elara",
      content: `Turn ${i} narrative text.`,
    }));

    // Seal 4 chapters -> 2 arcs -> 1 volume covering messages 0..15, plus 1 unconsolidated chapter covering 16..19.
    for (let i = 0; i < 5; i += 1) {
      const cand = selectSealCandidate(timeline, msgs, settings);
      expect(cand).not.toBeNull();
      timeline.chapters.push(buildChapterRecord({ timeline, candidate: cand!, title: `Ch ${i + 1}`, deltaSummary: `Delta ${i + 1}`, entities: ["Rowan"] }));
    }
    for (let i = 0; i < 2; i += 1) {
      const arcCand = selectArcCandidate(timeline, settings);
      expect(arcCand).not.toBeNull();
      timeline.arcs.push(buildArcRecord({ timeline, candidate: arcCand!, title: `Arc ${i + 1}`, summary: `Arc summary ${i + 1}` }));
    }
    const volCand = selectVolumeCandidate(timeline, settings);
    expect(volCand).not.toBeNull();
    timeline.volumes.push(buildVolumeRecord({ timeline, candidate: volCand!, title: "The First Saga", summary: "Volume 1 summary covering m0..m15." }));

    // Simulate a small-context host that CLIPPED messages 0..19 completely, passing ONLY m20..m23!
    const clippedPrompt = makeLlmHistory(msgs.slice(20));
    const compiled = compilePrompt({ messages: clippedPrompt, timeline, settings });

    expect(compiled.preview.splicedVolumes).toHaveLength(1);
    expect(compiled.preview.splicedArcs).toHaveLength(0); // both arcs consolidated into Volume 1!
    expect(compiled.preview.splicedChapters).toHaveLength(1); // Chapter 5 (m16..m19) still unconsolidated!

    const volIdx = compiled.messages.findIndex((m) => typeof m.content === "string" && m.content.includes("Volume 1: The First Saga"));
    const chapIdx = compiled.messages.findIndex((m) => typeof m.content === "string" && m.content.includes("Chapter 5: Ch 5"));
    const firstTurnIdx = compiled.messages.findIndex((m) => m.sourceMessageId === "m20");

    expect(volIdx).toBeGreaterThan(0);
    expect(chapIdx).toBeGreaterThan(volIdx);
    expect(firstTurnIdx).toBeGreaterThan(chapIdx);
    expect(compiled.messages[volIdx].role).toBe("assistant");
  });
});
