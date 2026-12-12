import { env } from "../config/env";
import { AppError } from "../utils/errors";
import { PageContent } from "./chunker";

interface TextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

/**
 * Heuristic: many items sharing similar Y with multiple distinct X columns => table-like.
 */
function looksLikeTable(items: TextItem[]): boolean {
  if (items.length < 8) return false;
  const rows = new Map<number, number[]>();
  for (const item of items) {
    const y = Math.round(item.transform[5] / 3) * 3;
    const x = item.transform[4];
    const xs = rows.get(y) ?? [];
    xs.push(x);
    rows.set(y, xs);
  }
  let multiColRows = 0;
  for (const xs of rows.values()) {
    const unique = new Set(xs.map((x) => Math.round(x / 20)));
    if (unique.size >= 3) multiColRows += 1;
  }
  return multiColRows >= 3;
}

function itemsToText(items: TextItem[], asTable: boolean): string {
  if (!asTable) {
    return items
      .map((i) => i.str)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const rows = new Map<number, TextItem[]>();
  for (const item of items) {
    const y = Math.round(item.transform[5] / 4) * 4;
    const list = rows.get(y) ?? [];
    list.push(item);
    rows.set(y, list);
  }

  const sortedYs = [...rows.keys()].sort((a, b) => b - a);
  const lines: string[] = [];
  for (const y of sortedYs) {
    const row = (rows.get(y) ?? []).sort((a, b) => a.transform[4] - b.transform[4]);
    const cells = row.map((i) => i.str.trim()).filter(Boolean);
    if (cells.length) {
      lines.push(`| ${cells.join(" | ")} |`);
    }
  }
  return lines.join("\n");
}

export async function extractPdfPages(buffer: Buffer): Promise<{ pages: PageContent[]; pageCount: number }> {
  // Dynamic import keeps pdfjs ESM compatible with our CJS runtime.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  let pdf;
  try {
    const data = new Uint8Array(buffer);
    pdf = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise;
  } catch {
    throw new AppError(422, "PDF_PARSE_FAILED", "Could not parse this PDF. It may be encrypted or corrupted.");
  }

  if (pdf.numPages > env.maxPdfPages) {
    throw new AppError(
      422,
      "PDF_TOO_LONG",
      `PDF has ${pdf.numPages} pages; maximum allowed is ${env.maxPdfPages}`
    );
  }

  const pages: PageContent[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const items = (textContent.items as TextItem[]).filter((i) => typeof i.str === "string" && i.str.trim());
    const asTable = looksLikeTable(items);
    const text = itemsToText(items, asTable);
    if (text) {
      pages.push({
        pageNumber: pageNum,
        text,
        contentType: asTable ? "table" : "text",
      });
    }
  }

  if (pages.length === 0) {
    throw new AppError(
      422,
      "PDF_EMPTY",
      "No extractable text found. Scanned/image-only PDFs are not supported in v1."
    );
  }

  return { pages, pageCount: pdf.numPages };
}

export function validatePdfMagic(buffer: Buffer): void {
  const header = buffer.subarray(0, 5).toString("utf8");
  if (!header.startsWith("%PDF-")) {
    throw new AppError(400, "INVALID_FILE", "Only PDF files are supported");
  }
}
