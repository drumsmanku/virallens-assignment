import { describe, expect, it } from "vitest";
import { chunkPages, estimateTokens } from "./chunker";

describe("chunker", () => {
  it("estimates tokens roughly", () => {
    expect(estimateTokens("abcd")).toBe(1);
    expect(estimateTokens("a".repeat(400))).toBe(100);
  });

  it("preserves page ranges across chunks", () => {
    const pages = [
      { pageNumber: 1, text: "Alpha ".repeat(200), contentType: "text" as const },
      { pageNumber: 2, text: "Beta ".repeat(200), contentType: "text" as const },
      { pageNumber: 3, text: "Gamma ".repeat(200), contentType: "text" as const },
    ];
    const chunks = chunkPages(pages);
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0].pageStart).toBeGreaterThanOrEqual(1);
    expect(chunks[chunks.length - 1].pageEnd).toBe(3);
    chunks.forEach((c, i) => expect(c.chunkIndex).toBe(i));
  });

  it("keeps table pages marked as table when possible", () => {
    const pages = [
      {
        pageNumber: 1,
        text: "| A | B |\n| 1 | 2 |\n| 3 | 4 |",
        contentType: "table" as const,
      },
    ];
    const chunks = chunkPages(pages);
    expect(chunks[0].contentType).toBe("table");
    expect(chunks[0].content).toContain("| A | B |");
  });
});
