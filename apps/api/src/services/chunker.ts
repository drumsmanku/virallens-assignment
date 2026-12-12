export interface PageContent {
  pageNumber: number;
  text: string;
  contentType: "text" | "table";
}

export interface ChunkDraft {
  content: string;
  tokenCount: number;
  pageStart: number;
  pageEnd: number;
  contentType: "text" | "table";
  chunkIndex: number;
}

const TARGET_TOKENS = 800;
const OVERLAP_TOKENS = 120;

/** Rough token estimate: ~4 chars per token */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function cleanText(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Split pages into overlapping chunks while preserving page ranges.
 * Tables are kept as whole units when possible.
 */
export function chunkPages(pages: PageContent[]): ChunkDraft[] {
  const chunks: ChunkDraft[] = [];
  let buffer = "";
  let pageStart = 1;
  let pageEnd = 1;
  let contentType: "text" | "table" = "text";
  let chunkIndex = 0;

  const flush = () => {
    const content = cleanText(buffer);
    if (!content) {
      buffer = "";
      return;
    }
    chunks.push({
      content,
      tokenCount: estimateTokens(content),
      pageStart,
      pageEnd,
      contentType,
      chunkIndex,
    });
    chunkIndex += 1;

    // overlap: keep tail of previous chunk
    const words = content.split(/\s+/);
    const overlapWordCount = Math.min(words.length, OVERLAP_TOKENS);
    const overlap = words.slice(-overlapWordCount).join(" ");
    buffer = overlap;
    pageStart = pageEnd;
    contentType = "text";
  };

  for (const page of pages) {
    const pageText = cleanText(page.text);
    if (!pageText) continue;

    if (!buffer) {
      pageStart = page.pageNumber;
      contentType = page.contentType;
    }
    pageEnd = page.pageNumber;

    if (page.contentType === "table") {
      // Prefer keeping tables intact
      if (estimateTokens(buffer) > 0 && estimateTokens(buffer) + estimateTokens(pageText) > TARGET_TOKENS) {
        flush();
        pageStart = page.pageNumber;
        pageEnd = page.pageNumber;
        contentType = "table";
      } else if (!buffer) {
        contentType = "table";
      }
      buffer = buffer ? `${buffer}\n\n${pageText}` : pageText;
      if (estimateTokens(buffer) >= TARGET_TOKENS) {
        flush();
      }
      continue;
    }

    const paragraphs = pageText.split(/\n{2,}/);
    for (const para of paragraphs) {
      const next = buffer ? `${buffer}\n\n${para}` : para;
      if (estimateTokens(next) > TARGET_TOKENS && buffer) {
        flush();
        pageStart = page.pageNumber;
        pageEnd = page.pageNumber;
        buffer = para;
      } else {
        buffer = next;
        pageEnd = page.pageNumber;
      }

      if (estimateTokens(buffer) >= TARGET_TOKENS) {
        flush();
      }
    }
  }

  if (cleanText(buffer)) {
    // final flush without forcing overlap regeneration
    const content = cleanText(buffer);
    chunks.push({
      content,
      tokenCount: estimateTokens(content),
      pageStart,
      pageEnd,
      contentType,
      chunkIndex,
    });
  }

  return chunks;
}
