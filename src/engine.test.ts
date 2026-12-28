import { describe, expect, it } from "vitest";
import { buildArcRecord, buildChapterRecord, selectArcCandidate, selectSealCandidate } from "./chapters";
import {
  cloneForkTimeline,
  createTimeline,
  DEFAULT_SETTINGS,
  messageContentHash,
  reconcileTimelineWithTranscript,
  recordManualOverride,
  reduceLedger,
} from "./engine";
import type { ChatMessageLike, LedgerEvent } from "./types";

function makeMsg(index: number, role: "user" | "assistant", content: string, name?: string): ChatMessageLike {
  return {
    id: `m${index}`,
    index_in_chat: index,
    role,
    name: name ?? (role === "user" ? "Rowan" : "Elara"),
    content,
  };
}

function makeEvent(
  id: string,
  kind: LedgerEvent["kind"],
  msg: ChatMessageLike,
  payload: Record<string, unknown>,
  targetId: string | null = null,
): LedgerEvent {
  return {
    id,
    kind,
    targetId,
    timestamp: 1000 + (msg.index_in_chat ?? 0),
    evidence: {
      messageId: msg.id,
      messageIndex: msg.index_in_chat ?? 0,
      contentHash: messageContentHash(msg),
      excerpt: msg.content.slice(0, 60),
    },
    payload,
  };
}

describe("Event-Sourced Ledger Reducer & Provenance", () => {
  it("reduces add, supersede, retract, secrets, anchors, and manual locks deterministically", () => {
    const timeline = createTimeline("chat-1");
    const m0 = makeMsg(0, "assistant", "Elara keeps the brass key hidden inside her boot.");
    const m1 = makeMsg(1, "assistant", "Elara moved the brass key into the floorboards.");
    const m2 = makeMsg(2, "assistant", "Elara tells Rowan about the brass key.");

    timeline.events.push(
      makeEvent("e1", "add_fact", m0, { id: "f1", text: "Brass key is in Elara's boot", category: "object", entities: ["Elara", "brass key"] }),
      makeEvent("e2", "supersede_fact", m1, { newId: "f2", text: "Brass key is hidden under the floorboards", category: "object", entities: ["Elara", "brass key"] }, "f1"),
      makeEvent("e3", "set_secret", m0, {
        id: "s1",
        summary: "Elara stole the brass key from the magistrate.",
        knownBy: ["Elara"],
        concealedFrom: ["Rowan", "Magistrate"],
        falseBeliefs: [{ actor: "Magistrate", belief: "The key was lost at sea" }],
      }),
      makeEvent("e4", "reveal_secret", m2, { revealedTo: ["Rowan"] }, "s1"),
      makeEvent("e5", "add_anchor", m0, {
        id: "a1",
        kind: "vow",
        quote: "If the bells ring twice, burn the ledger.",
        note: "Elara's emergency code",
        entities: ["Elara"],
      }),
    );

    const state = reduceLedger(timeline);
    expect(state.facts["f1"].status).toBe("superseded");
    expect(state.facts["f1"].supersededBy).toBe("f2");
    expect(state.facts["f2"].status).toBe("active");
    expect(state.secrets["s1"].knownBy).toEqual(["Elara", "Rowan"]);
    expect(state.secrets["s1"].concealedFrom).toEqual(["Magistrate"]);
    expect(state.secrets["s1"].falseBeliefs).toHaveLength(1);
    expect(state.anchors["a1"].quote).toBe("If the bells ring twice, burn the ledger.");

    // Manual override survives rebuilds.
    recordManualOverride(timeline, "fact", "f2", "patch", { pinned: true, locked: true });
    expect(timeline.reduced.facts["f2"].pinned).toBe(true);
    expect(timeline.reduced.facts["f2"].locked).toBe(true);
  });

  it("prunes ghost facts and invalidated chapters cleanly on message swipe/edit", () => {
    const timeline = createTimeline("chat-swipe");
    timeline.active = true;
    const msgs = Array.from({ length: 16 }, (_, i) =>
      makeMsg(i, i % 2 === 0 ? "user" : "assistant", `Turn ${i}: original timeline prose with detail ${i}.`),
    );

    timeline.events.push(
      makeEvent("e1", "add_fact", msgs[2], { id: "f-keep", text: "Early established fact", category: "world", entities: ["Elara"] }),
      makeEvent("e2", "add_fact", msgs[5], { id: "f-ghost", text: "Ghost fact from abandoned swipe", category: "event", entities: ["Elara"] }),
    );
    for (const m of msgs) {
      timeline.analyzedMessageHashes[m.id] = messageContentHash(m);
    }

    const candidate = selectSealCandidate(timeline, msgs, { ...DEFAULT_SETTINGS, verbatimTailMessages: 4, minChapterMessages: 6, maxChapterMessages: 8 });
    expect(candidate).not.toBeNull();
    const chap = buildChapterRecord({
      timeline,
      candidate: candidate!,
      title: "Opening Act",
      deltaSummary: "Summary covering messages 0..7",
      entities: ["Elara"],
    });
    timeline.chapters.push(chap);

    // Now swipe/edit message 5!
    const swipedMsgs = msgs.map((m) => (m.id === "m5" ? { ...m, content: "Turn 5: completely different swiped timeline!" } : m));
    const report = reconcileTimelineWithTranscript(timeline, swipedMsgs);

    expect(report.invalidatedEventIds).toContain("e2");
    expect(report.invalidatedEventIds).not.toContain("e1");
    expect(report.invalidatedChapterIds).toContain(chap.id);
    expect(timeline.reduced.facts["f-keep"]?.status).toBe("active");
    expect(timeline.reduced.facts["f-ghost"]).toBeUndefined();
    expect(report.pendingMessages.map((m) => m.id)).toContain("m5");
  });

  it("seals chapters at scene_shift boundaries and preserves active verbatim anchors across Arc consolidation", () => {
    const timeline = createTimeline("chat-scenes");
    timeline.active = true;
    const settings = { ...DEFAULT_SETTINGS, verbatimTailMessages: 4, minChapterMessages: 4, maxChapterMessages: 10, chaptersPerArc: 2 };
    const msgs = Array.from({ length: 24 }, (_, i) =>
      makeMsg(i, i % 2 === 0 ? "user" : "assistant", `Turn ${i}: detailed narrative prose describing actions and dialogue.`),
    );

    // Place a scene_shift at message 6 (inside [4, 10]) and a verbatim anchor at message 2.
    timeline.events.push(
      makeEvent("anc-1", "add_anchor", msgs[2], {
        id: "anchor-vow",
        kind: "vow",
        quote: "Never speak the warden's true name inside the abbey.",
        note: "Sworn by Rowan",
        entities: ["Rowan", "Warden"],
      }),
      makeEvent("shift-1", "scene_shift", msgs[6], {
        location: "Old Harbour",
        timeCue: "Midnight",
        presentCast: ["Rowan", "Elara"],
      }),
    );
    timeline.reduced = reduceLedger(timeline);

    const c1 = selectSealCandidate(timeline, msgs, settings);
    expect(c1).not.toBeNull();
    expect(c1!.sealReason).toBe("scene_shift");
    expect(c1!.messages.length).toBe(6);

    const chap1 = buildChapterRecord({
      timeline,
      candidate: c1!,
      title: "Abbey Oath",
      deltaSummary: "Rowan swore the oath before departing for Old Harbour.",
      entities: ["Rowan", "Elara"],
    });
    timeline.chapters.push(chap1);
    expect(chap1.anchorIds).toContain("anchor-vow");

    const c2 = selectSealCandidate(timeline, msgs, settings);
    expect(c2).not.toBeNull();
    const chap2 = buildChapterRecord({
      timeline,
      candidate: c2!,
      title: "Midnight Docks",
      deltaSummary: "They boarded the cutter in fog.",
      entities: ["Rowan", "Elara"],
    });
    timeline.chapters.push(chap2);

    const arcCand = selectArcCandidate(timeline, settings);
    expect(arcCand).not.toBeNull();
    expect(arcCand!.preservedAnchors.map((a) => a.id)).toContain("anchor-vow");

    const arc = buildArcRecord({
      timeline,
      candidate: arcCand!,
      title: "Escape from the Abbey",
      summary: "Rowan and Elara fled the abbey via Old Harbour.",
    });
    timeline.arcs.push(arc);

    expect(arc.preservedAnchorIds).toContain("anchor-vow");
    expect(timeline.reduced.anchors["anchor-vow"].status).toBe("active");
    expect(chap1.consolidatedIntoArcId).toBe(arc.id);
    expect(chap2.consolidatedIntoArcId).toBe(arc.id);
  });

  it("cleanly clones inherited prefix state into a forked chat without post-fork leakage", () => {
    const source = createTimeline("chat-origin");
    source.active = true;
    const srcMsgs = Array.from({ length: 8 }, (_, i) => makeMsg(i, i % 2 === 0 ? "user" : "assistant", `Message ${i}`));
    source.events.push(
      makeEvent("e-pre", "add_fact", srcMsgs[2], { id: "f-pre", text: "Pre-fork truth", category: "world", entities: ["Elara"] }),
      makeEvent("e-post", "add_fact", srcMsgs[6], { id: "f-post", text: "Post-fork event", category: "event", entities: ["Elara"] }),
    );
    source.reduced = reduceLedger(source);

    // Fork at index 4 with new message IDs!
    const forkMsgs: ChatMessageLike[] = srcMsgs.slice(0, 5).map((m, i) => ({
      ...m,
      id: `fork-m${i}`,
    }));

    const forked = cloneForkTimeline(source, "chat-fork", srcMsgs, forkMsgs);
    expect(forked.chatId).toBe("chat-fork");
    expect(forked.reduced.facts["f-pre"]?.status).toBe("active");
    expect(forked.reduced.facts["f-post"]).toBeUndefined();
    expect(forked.events.every((e) => e.evidence.messageId.startsWith("fork-"))).toBe(true);
  });

  it("supports fixed-window cadence (e.g., trigger at 40 messages, seal oldest 20, keep newest 20 verbatim)", () => {
    const timeline = createTimeline("chat-40-20");
    timeline.active = true;
    const settings = {
      ...DEFAULT_SETTINGS,
      verbatimTailMessages: 20,
      minChapterMessages: 20,
      maxChapterMessages: 20,
      sealOnSceneShifts: false,
    };

    // At 39 messages: NOT ready yet (0 sidecar calls in windowed mode).
    const msgs39 = Array.from({ length: 39 }, (_, i) => makeMsg(i, i % 2 === 0 ? "user" : "assistant", `Message ${i}`));
    expect(selectSealCandidate(timeline, msgs39, settings)).toBeNull();

    // At 40 messages: triggers and selects EXACTLY the oldest 20 (m0..m19), leaving m20..m39 verbatim!
    const msgs40 = [...msgs39, makeMsg(39, "assistant", "Message 39")];
    const c1 = selectSealCandidate(timeline, msgs40, settings);
    expect(c1).not.toBeNull();
    expect(c1!.sealReason).toBe("window_cap");
    expect(c1!.messages).toHaveLength(20);
    expect(c1!.messages[0].id).toBe("m0");
    expect(c1!.messages[19].id).toBe("m19");

    timeline.chapters.push(buildChapterRecord({ timeline, candidate: c1!, title: "Ch 1", deltaSummary: "m0..m19", entities: ["Rowan"] }));

    // Next 19 messages (total 59 -> 39 uncovered): still idle!
    const msgs59 = [...msgs40, ...Array.from({ length: 19 }, (_, i) => makeMsg(40 + i, (40 + i) % 2 === 0 ? "user" : "assistant", `Message ${40 + i}`))];
    expect(selectSealCandidate(timeline, msgs59, settings)).toBeNull();

    // At 60 messages (40 uncovered again: m20..m59): seals oldest 20 (m20..m39), leaving m40..m59 verbatim!
    const msgs60 = [...msgs59, makeMsg(59, "assistant", "Message 59")];
    const c2 = selectSealCandidate(timeline, msgs60, settings);
    expect(c2).not.toBeNull();
    expect(c2!.messages).toHaveLength(20);
    expect(c2!.messages[0].id).toBe("m20");
    expect(c2!.messages[19].id).toBe("m39");
  });
});
