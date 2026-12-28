declare const spindle: import("lumiverse-spindle-types").SpindleAPI;

import type {
  DecisionAnswer,
  DecisionEvaluationInput,
  DecisionQuestion,
  DecisionResult,
} from "lumiverse-spindle-types";
import type { ChatMessageLike, ControllerRunRecord, LumiMemorySettings } from "./types";

const DECISION_TIMEOUT_MS = 15_000;

export type MemoryDecisionQuestions = {
  scene_boundary?: DecisionQuestion;
  worth_extracting?: DecisionQuestion;
  verbatim_anchor_present?: DecisionQuestion;
};

export interface MemoryDecisionVerdict {
  ok: boolean;
  sceneBoundary: boolean;
  sceneBoundaryProb: number | null;
  worthExtracting: boolean;
  worthExtractingProb: number | null;
  verbatimAnchorPresent: boolean;
  verbatimAnchorProb: number | null;
  /** True when the Decision model is confident this batch is pure filler with no durable state or anchor. */
  confidentSkipExtraction: boolean;
  model: string | null;
  durationMs: number;
  error: string | null;
}

export type DecisionEvaluatorFn = (
  input: DecisionEvaluationInput<Record<string, DecisionQuestion>>,
  options?: { signal?: AbortSignal },
) => Promise<DecisionResult<Record<string, DecisionQuestion>>>;

function noulProbability(answer: DecisionAnswer | undefined): number | null {
  if (!answer || answer.type !== "noul") return null;
  return typeof answer.noul === "number" && Number.isFinite(answer.noul)
    ? Math.min(1, Math.max(0, answer.noul))
    : null;
}

/**
 * Pure verdict interpreter for LumiMemory's System-1 Decision answers.
 * Conservative by design: uncertain answers never skip extraction and never force an early scene break.
 */
export function interpretMemoryDecisionAnswers(
  answers: Record<string, DecisionAnswer | undefined>,
  confidenceFloor: number,
  meta: { model: string | null; durationMs: number },
): MemoryDecisionVerdict {
  const floor = Math.min(0.95, Math.max(0.5, confidenceFloor));
  const sceneProb = noulProbability(answers.scene_boundary);
  const worthProb = noulProbability(answers.worth_extracting);
  const anchorProb = noulProbability(answers.verbatim_anchor_present);

  const sceneBoundary = sceneProb !== null && sceneProb >= floor;
  const verbatimAnchorPresent = anchorProb !== null && anchorProb >= floor;
  // Confident "no" means P(yes) <= 1 - floor (e.g. <= 0.35 when floor is 0.65).
  const confidentNoWorth = worthProb !== null && worthProb <= 1 - floor;
  const confidentSkipExtraction = confidentNoWorth && !verbatimAnchorPresent && !sceneBoundary;
  const worthExtracting = !confidentSkipExtraction;

  return {
    ok: true,
    sceneBoundary,
    sceneBoundaryProb: sceneProb,
    worthExtracting,
    worthExtractingProb: worthProb,
    verbatimAnchorPresent,
    verbatimAnchorProb: anchorProb,
    confidentSkipExtraction,
    model: meta.model,
    durationMs: meta.durationMs,
    error: null,
  };
}

export function buildMemoryDecisionQuestions(options: {
  askSceneBoundary: boolean;
  askWorthExtracting: boolean;
}): Record<string, DecisionQuestion> {
  const questions: Record<string, DecisionQuestion> = {};
  if (options.askSceneBoundary) {
    questions.scene_boundary = {
      type: "noul",
      instructions:
        "Did a clear narrative scene break occur between the earlier exchange and the latest message(s) — such as moving to a new location, a meaningful time skip, key characters leaving/entering, or closing a dramatic beat so a new chapter can start cleanly?",
      criteria: {
        true: "A clear scene transition, time skip, location change, or beat closure happened.",
        false: "The same ongoing conversation, fight, or continuous beat is still in progress.",
      },
    };
  }
  if (options.askWorthExtracting) {
    questions.worth_extracting = {
      type: "noul",
      instructions:
        "Does the new exchange introduce or change any durable story fact, relationship stance, secret, plot thread, location, or meaningful character decision worth recording in long-term memory?",
      criteria: {
        true: "Contains new durable facts, plot developments, relationship shifts, secrets, or decisions.",
        false: "Purely atmospheric prose, routine banter, or repetition with no durable state change.",
      },
    };
    questions.verbatim_anchor_present = {
      type: "noul",
      instructions:
        "Does the new exchange contain a solemn vow, exact promise, distinctive nickname, physical injury, key object, or Chekhov's-gun detail whose exact wording should be preserved verbatim?",
      criteria: {
        true: "Contains a specific quote, vow, injury, nickname, or key item to preserve verbatim.",
        false: "No special verbatim anchor detail appears in this exchange.",
      },
    };
  }
  return questions;
}

function compactTranscriptForDecision(messages: readonly ChatMessageLike[], maxChars = 4200): string {
  const formatted = messages.map((m) => {
    const speaker = m.name?.trim() || m.role;
    const body = m.content.trim().slice(0, 750);
    return `[#${m.index_in_chat ?? 0} ${speaker}]: ${body}`;
  });
  let joined = formatted.join("\n\n");
  if (joined.length > maxChars) {
    joined = joined.slice(joined.length - maxChars);
  }
  return joined;
}

export async function evaluateMemoryDecisions(input: {
  userId: string;
  settings: LumiMemorySettings;
  priorContextMessages: readonly ChatMessageLike[];
  candidateMessages: readonly ChatMessageLike[];
  askSceneBoundary: boolean;
  askWorthExtracting: boolean;
  signal?: AbortSignal;
  evaluator?: DecisionEvaluatorFn;
}): Promise<{ verdict: MemoryDecisionVerdict; run: ControllerRunRecord }> {
  const startedAt = Date.now();
  const questions = buildMemoryDecisionQuestions({
    askSceneBoundary: input.askSceneBoundary,
    askWorthExtracting: input.askWorthExtracting,
  });

  if (Object.keys(questions).length === 0) {
    const emptyVerdict: MemoryDecisionVerdict = {
      ok: true,
      sceneBoundary: false,
      sceneBoundaryProb: null,
      worthExtracting: true,
      worthExtractingProb: null,
      verbatimAnchorPresent: false,
      verbatimAnchorProb: null,
      confidentSkipExtraction: false,
      model: null,
      durationMs: 0,
      error: null,
    };
    return {
      verdict: emptyVerdict,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "decision",
        startedAt,
        durationMs: 0,
        ok: true,
        provider: null,
        model: null,
        structuredSource: "tool",
        inputTokens: null,
        summary: "No decision questions requested.",
        error: null,
      },
    };
  }

  const evalFn: DecisionEvaluatorFn | null =
    input.evaluator ??
    (typeof spindle !== "undefined" && typeof spindle.decisions?.evaluate === "function"
      ? (req, opts) => spindle.decisions.evaluate(req, opts)
      : null);

  if (!evalFn) {
    const errMsg = "Host Decision API (decisions-v1) is unavailable.";
    return {
      verdict: {
        ok: false,
        sceneBoundary: false,
        sceneBoundaryProb: null,
        worthExtracting: true,
        worthExtractingProb: null,
        verbatimAnchorPresent: false,
        verbatimAnchorProb: null,
        confidentSkipExtraction: false,
        model: null,
        durationMs: Date.now() - startedAt,
        error: errMsg,
      },
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "decision",
        startedAt,
        durationMs: Date.now() - startedAt,
        ok: false,
        provider: null,
        model: null,
        structuredSource: "none",
        inputTokens: null,
        summary: errMsg,
        error: errMsg,
      },
    };
  }

  const statePayload = {
    earlier_exchange: compactTranscriptForDecision(input.priorContextMessages.slice(-4), 1800),
    new_exchange: compactTranscriptForDecision(input.candidateMessages.slice(-6), 2400),
  };

  const req: DecisionEvaluationInput<Record<string, DecisionQuestion>> = {
    state: statePayload,
    questions,
    userId: input.userId,
  };
  if (input.settings.decisionConnectionId) req.connection_id = input.settings.decisionConnectionId;
  if (input.settings.decisionModel.trim()) req.model = input.settings.decisionModel.trim();

  const timeoutCtrl = new AbortController();
  const timer = setTimeout(() => timeoutCtrl.abort(new Error("Decision model timed out.")), DECISION_TIMEOUT_MS);
  const onParentAbort = () => timeoutCtrl.abort(input.signal?.reason);
  input.signal?.addEventListener("abort", onParentAbort, { once: true });

  try {
    const res = await evalFn(req, { signal: timeoutCtrl.signal });
    const durationMs = Date.now() - startedAt;
    const verdict = interpretMemoryDecisionAnswers(res.answers, input.settings.decisionConfidenceFloor, {
      model: res.model ?? null,
      durationMs,
    });
    const parts: string[] = [];
    if (verdict.sceneBoundaryProb !== null) {
      parts.push(`scene_break=${verdict.sceneBoundaryProb.toFixed(2)}${verdict.sceneBoundary ? " (YES)" : ""}`);
    }
    if (verdict.worthExtractingProb !== null) {
      parts.push(`worth_extracting=${verdict.worthExtractingProb.toFixed(2)}${verdict.confidentSkipExtraction ? " (SKIP)" : ""}`);
    }
    if (verdict.verbatimAnchorProb !== null) {
      parts.push(`anchor=${verdict.verbatimAnchorProb.toFixed(2)}${verdict.verbatimAnchorPresent ? " (YES)" : ""}`);
    }
    return {
      verdict,
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "decision",
        startedAt,
        durationMs,
        ok: true,
        provider: res.provider ?? null,
        model: res.model ?? null,
        structuredSource: "tool",
        inputTokens: typeof res.usage?.input_tokens === "number" ? res.usage.input_tokens : null,
        summary: parts.join(" · ") || "Decision evaluated.",
        error: null,
      },
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const msg = error instanceof Error ? error.message : String(error);
    return {
      verdict: {
        ok: false,
        sceneBoundary: false,
        sceneBoundaryProb: null,
        worthExtracting: true,
        worthExtractingProb: null,
        verbatimAnchorPresent: false,
        verbatimAnchorProb: null,
        confidentSkipExtraction: false,
        model: null,
        durationMs,
        error: msg,
      },
      run: {
        id: `run:${startedAt.toString(36)}`,
        operation: "decision",
        startedAt,
        durationMs,
        ok: false,
        provider: null,
        model: null,
        structuredSource: "none",
        inputTokens: null,
        summary: "Decision evaluation failed (fell back safely).",
        error: msg,
      },
    };
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", onParentAbort);
  }
}

export async function testDecisionConnection(input: {
  userId: string;
  settings: LumiMemorySettings;
}): Promise<{ ok: boolean; message: string; durationMs: number; model: string | null }> {
  const samplePrior: ChatMessageLike[] = [
    { id: "sample-0", index_in_chat: 0, role: "assistant", name: "Elara", content: "They argued in the noisy harbor tavern until midnight, then stepped outside into the rain." },
  ];
  const sampleNew: ChatMessageLike[] = [
    { id: "sample-1", index_in_chat: 1, role: "user", name: "Rowan", content: "Three days later at the mountain abbey, Rowan swore: 'If the bells ring twice, burn the ledger.'" },
  ];
  const { verdict, run } = await evaluateMemoryDecisions({
    userId: input.userId,
    settings: input.settings,
    priorContextMessages: samplePrior,
    candidateMessages: sampleNew,
    askSceneBoundary: true,
    askWorthExtracting: true,
  });
  if (!verdict.ok) {
    return {
      ok: false,
      message: verdict.error ?? "Decision test failed.",
      durationMs: verdict.durationMs,
      model: verdict.model,
    };
  }
  return {
    ok: true,
    message: `Connected in ${verdict.durationMs}ms · ${run.summary}`,
    durationMs: verdict.durationMs,
    model: verdict.model,
  };
}
