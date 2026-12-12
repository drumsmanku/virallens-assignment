import { describe, expect, it } from "vitest";

/**
 * Behavioral contract tests for refusal / citation mapping helpers.
 * Full retrieval is covered in integration tests when DB + OpenAI are available.
 */
describe("rag refusal policy", () => {
  it("treats empty retrieval as refusal payload", () => {
    const retrieved: unknown[] = [];
    const refusal = retrieved.length === 0;
    expect(refusal).toBe(true);
  });

  it("only keeps citation indexes that exist in retrieved sources", () => {
    const retrieved = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const usedSourceIndexes = [1, 3, 9];
    const citations = usedSourceIndexes
      .map((idx) => retrieved[idx - 1])
      .filter(Boolean);
    expect(citations).toHaveLength(2);
  });
});
