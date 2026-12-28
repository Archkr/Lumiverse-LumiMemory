import { describe, expect, it } from "vitest";
import {
  buildMemoryDecisionQuestions,
  evaluateMemoryDecisions,
  interpretMemoryDecisionAnswers,
} from "./decisions";
import { DEFAULT_SETTINGS } from "./engine";
import type { ChatMessageLike } from "./types";

describe("Native Decision Model (decisions-v1) Adapter", () => {
  it("skips full LLM extraction only when confident no durable state, no anchor, and no scene break", () => {
    const filler = interpretMemoryDecisionAnswers(
      {
        scene_boundary: { type: "noul", noul: 0.12 },
        worth_extracting: { type: "noul", noul: 0.18 },
        verbatim_anchor_present: { type: "noul", noul: 0.10 },
      },
      0.65,
      { model: "jev-preview", durationMs: 42 },
    );
    expect(filler.confidentSkipExtraction).toBe(true);
    expect(filler.worthExtracting).toBe(false);
    expect(filler.sceneBoundary).toBe(false);

    // Even if worth_extracting is low, a high-confidence verbatim anchor MUST NOT be skipped!
    const anchorOverride = interpretMemoryDecisionAnswers(
      {
        scene_boundary: { type: "noul", noul: 0.1 },
        worth_extracting: { type: "noul", noul: 0.2 },
        verbatim_anchor_present: { type: "noul", noul: 0.85 },
      },
      0.65,
      { model: "jev-preview", durationMs: 38 },
    );
    expect(anchorOverride.verbatimAnchorPresent).toBe(true);
    expect(anchorOverride.confidentSkipExtraction).toBe(false);
    expect(anchorOverride.worthExtracting).toBe(true);

    // Uncertain answers (near 0.5) never skip extraction and never force an early scene break.
    const uncertain = interpretMemoryDecisionAnswers(
      {
        scene_boundary: { type: "noul", noul: 0.52 },
        worth_extracting: { type: "noul", noul: 0.45 },
        verbatim_anchor_present: { type: "noul", noul: 0.4 },
      },
      0.65,
      { model: "jev-preview", durationMs: 45 },
    );
    expect(uncertain.sceneBoundary).toBe(false);
    expect(uncertain.confidentSkipExtraction).toBe(false);
  });

  it("evaluates scene breaks via injected Decision evaluator and degrades gracefully on error", async () => {
    const prior: ChatMessageLike[] = [
      { id: "m0", index_in_chat: 0, role: "assistant", name: "Elara", content: "They finished negotiating at the docks." },
    ];
    const next: ChatMessageLike[] = [
      { id: "m1", index_in_chat: 1, role: "user", name: "Rowan", content: "The next morning, Rowan woke alone at the mountain abbey." },
    ];

    const questions = buildMemoryDecisionQuestions({ askSceneBoundary: true, askWorthExtracting: false });
    expect(Object.keys(questions)).toEqual(["scene_boundary"]);

    const okRes = await evaluateMemoryDecisions({
      userId: "u1",
      settings: { ...DEFAULT_SETTINGS, decisionsEnabled: true, decisionConfidenceFloor: 0.65 },
      priorContextMessages: prior,
      candidateMessages: next,
      askSceneBoundary: true,
      askWorthExtracting: false,
      evaluator: async () => ({
        model: "mercury-decide",
        provider: "inception",
        answers: { scene_boundary: { type: "noul", noul: 0.91 } },
      }),
    });
    expect(okRes.verdict.ok).toBe(true);
    expect(okRes.verdict.sceneBoundary).toBe(true);
    expect(okRes.run.ok).toBe(true);
    expect(okRes.run.summary).toContain("scene_break=0.91 (YES)");

    const failRes = await evaluateMemoryDecisions({
      userId: "u1",
      settings: { ...DEFAULT_SETTINGS, decisionsEnabled: true },
      priorContextMessages: prior,
      candidateMessages: next,
      askSceneBoundary: true,
      askWorthExtracting: true,
      evaluator: async () => {
        throw new Error("Upstream 503");
      },
    });
    expect(failRes.verdict.ok).toBe(false);
    expect(failRes.verdict.worthExtracting).toBe(true);
    expect(failRes.verdict.sceneBoundary).toBe(false);
  });
});
