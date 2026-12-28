import { describe, expect, it } from "vitest";
import {
  normalizeArcOutput,
  normalizeChapterOutput,
  normalizeExtractionEvents,
  parseJsonValue,
  sanitizeControllerText,
} from "./controller";
import type { ChatMessageLike } from "./types";

describe("Controller Parsing & Reconciliation Validation", () => {
  it("strips DeepSeek <think> blocks and parses JSON wrapped in prose or fences", () => {
    const noisy = `<think>Let me double check {not valid json} first.</think>
Sure! Here is the structured JSON output:
\`\`\`json
{
  "events": [
    {
      "kind": "add_fact",
      "messageId": "m1",
      "targetId": null,
      "excerpt": "silver locket",
      "payload": { "text": "Elara wears a silver locket", "category": "object", "entities": ["Elara"] }
    }
  ]
}
\`\`\``;

    expect(sanitizeControllerText(noisy)).not.toContain("<think>");
    const parsed = parseJsonValue(noisy) as { events?: unknown[] };
    expect(parsed).not.toBeNull();
    expect(Array.isArray(parsed.events)).toBe(true);
    expect(parsed.events).toHaveLength(1);
  });

  it("rejects events citing unknown messageIds, missing targetIds, or duplicates", () => {
    const batch: ChatMessageLike[] = [
      { id: "m10", index_in_chat: 10, role: "assistant", name: "Elara", content: "Elara broke the seal." },
    ];

    const parsed = {
      events: [
        { kind: "add_fact", messageId: "m10", payload: { text: "The seal is broken", category: "event", entities: ["Elara"] } },
        // Duplicate of above:
        { kind: "add_fact", messageId: "m10", payload: { text: "The seal is broken", category: "event", entities: ["Elara"] } },
        // Unknown messageId (hallucinated):
        { kind: "add_fact", messageId: "m999", payload: { text: "Hallucinated fact", category: "world" } },
        // Missing targetId on resolve_thread:
        { kind: "resolve_thread", messageId: "m10", targetId: null, payload: {} },
        // Valid resolve_thread:
        { kind: "resolve_thread", messageId: "m10", targetId: "thread-1", payload: { summary: "Seal broken" } },
      ],
    };

    const events = normalizeExtractionEvents(parsed, batch);
    expect(events).toHaveLength(2);
    expect(events[0].kind).toBe("add_fact");
    expect(events[1].kind).toBe("resolve_thread");
    expect(events[1].targetId).toBe("thread-1");
  });

  it("normalizes chapter and arc controller outputs cleanly", () => {
    const ch = normalizeChapterOutput({ title: "  Shattered Seal ", deltaSummary: "Elara broke the vault seal.", entities: ["Elara", "elara", "Vault"] }, 3);
    expect(ch).toEqual({
      title: "Shattered Seal",
      deltaSummary: "Elara broke the vault seal.",
      entities: ["Elara", "Vault"],
    });
    expect(normalizeChapterOutput({ title: "Empty" }, 4)).toBeNull();

    const arc = normalizeArcOutput({ summary: "The vault fell open and war began." }, 2);
    expect(arc).toEqual({
      title: "Arc 2",
      summary: "The vault fell open and war began.",
    });
  });
});
