import { describe, expect, it, vi } from "vitest";
import {
  extractLedgerEvents,
  normalizeArcOutput,
  normalizeChapterOutput,
  normalizeExtractionEvents,
  parseJsonValue,
  resetControllerCompatibilityCaches,
  sanitizeControllerText,
} from "./controller";
import { cleanAnchorQuote, createTimeline, DEFAULT_SETTINGS, formatAnchorQuote } from "./engine";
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

  it("falls back automatically to plain JSON when a provider throws a malformed tool call error", async () => {
    resetControllerCompatibilityCaches();
    const calls: Array<{ tools?: unknown }> = [];
    const quiet = vi.fn(async (req: { tools?: unknown }) => {
      calls.push({ tools: req.tools });
      if (req.tools) {
        throw new Error("NanoGPT stream failed: Partial response received, but the final tool call was malformed and was not executed.");
      }
      return {
        content: JSON.stringify({
          events: [
            {
              kind: "add_fact",
              messageId: "m1",
              targetId: null,
              excerpt: "met at the bar",
              payload: { text: "Kohaku and Haruhime met at the Hostess of Fertility.", category: "event", entities: ["Kohaku", "Haruhime"] },
            },
          ],
        }),
      };
    });

    (globalThis as Record<string, unknown>).spindle = {
      connections: {
        get: async () => ({ id: "c-nano", provider: "nanogpt", model: "glm-5" }),
        list: async () => [],
      },
      generate: { quiet },
    };

    const timeline = createTimeline("chat-nano");
    const batch: ChatMessageLike[] = [
      { id: "m1", index_in_chat: 0, role: "assistant", name: "Narrator", content: "Kohaku met Haruhime at the Hostess of Fertility." },
    ];
    const settings = { ...DEFAULT_SETTINGS, controllerConnectionId: "c-nano" };

    const first = await extractLedgerEvents({ userId: "u1", chatId: "chat-nano", timeline, batch, settings });
    expect(first.run.ok).toBe(true);
    expect(first.run.structuredSource).toBe("content_json");
    expect(first.events).toHaveLength(1);
    expect(calls).toHaveLength(2);
    expect(calls[0].tools).toBeDefined();
    expect(calls[1].tools).toBeUndefined();

    // Second call on the same provider+model should skip tools immediately via cache.
    const second = await extractLedgerEvents({ userId: "u1", chatId: "chat-nano", timeline, batch, settings });
    expect(second.run.ok).toBe(true);
    expect(calls).toHaveLength(3);
    expect(calls[2].tools).toBeUndefined();
  });

  it("cleans redundant outer quotes on verbatim anchors without breaking internal dialogue quotes", () => {
    expect(formatAnchorQuote('"Second time I step over it, I get to pet it."')).toBe(
      '"Second time I step over it, I get to pet it."',
    );
    expect(formatAnchorQuote('""*Argentum*," he breathed. ... "That\'s half of a very good joke.""')).toBe(
      '"*Argentum*," he breathed. ... "That\'s half of a very good joke."',
    );
    expect(formatAnchorQuote('"*Argentum*," he breathed. ... "That\'s half of a very good joke."')).toBe(
      '"*Argentum*," he breathed. ... "That\'s half of a very good joke."',
    );
    expect(cleanAnchorQuote('"Silver locket"')).toBe("Silver locket");
    expect(formatAnchorQuote("Silver locket")).toBe('"Silver locket"');
  });
});
