import { env } from "../config/env";
import { chunkPages } from "../services/chunker";
import { insertEmbedding, deleteEmbeddingsForVersions } from "../services/embeddingStore";
import { embedTexts } from "../services/openaiService";
import { extractPdfPages } from "../services/pdfExtractor";
import { localStorageService } from "../services/storageService";
import { prisma } from "../utils/prisma";

const queue: string[] = [];
let running = false;

export function enqueueVersionProcessing(versionId: string): void {
  queue.push(versionId);
  void drain();
}

async function drain(): Promise<void> {
  if (running) return;
  running = true;
  while (queue.length > 0) {
    const versionId = queue.shift()!;
    try {
      await processVersion(versionId);
    } catch (err) {
      console.error(`Failed processing version ${versionId}`, err);
      await markFailed(versionId, err);
    }
  }
  running = false;
}

async function markFailed(versionId: string, err: unknown): Promise<void> {
  const message = err instanceof Error ? err.message : "Processing failed";
  const version = await prisma.documentVersion.update({
    where: { id: versionId },
    data: { status: "failed", errorMessage: message.slice(0, 1000) },
  });
  await prisma.document.update({
    where: { id: version.documentId },
    data: { status: "failed" },
  });
}

export async function processVersion(versionId: string): Promise<void> {
  const version = await prisma.documentVersion.findUnique({ where: { id: versionId } });
  if (!version) return;

  await prisma.documentVersion.update({
    where: { id: versionId },
    data: { status: "processing", errorMessage: null },
  });
  await prisma.document.update({
    where: { id: version.documentId },
    data: { status: "processing" },
  });

  const buffer = await localStorageService.read(version.storageKey);
  const { pages, pageCount } = await extractPdfPages(buffer);

  if (pageCount > env.maxPdfPages) {
    throw new Error(`PDF exceeds max pages (${env.maxPdfPages})`);
  }

  const drafts = chunkPages(pages);
  if (drafts.length === 0) {
    throw new Error("No chunks produced from PDF");
  }

  // Remove any prior chunks for this version (retry safety)
  await deleteEmbeddingsForVersions([versionId]);
  await prisma.documentChunk.deleteMany({ where: { versionId } });

  const createdChunks = [];
  for (const draft of drafts) {
    const chunk = await prisma.documentChunk.create({
      data: {
        versionId,
        documentId: version.documentId,
        userId: version.userId,
        chunkIndex: draft.chunkIndex,
        content: draft.content,
        tokenCount: draft.tokenCount,
        pageStart: draft.pageStart,
        pageEnd: draft.pageEnd,
        contentType: draft.contentType,
      },
    });
    createdChunks.push(chunk);
  }

  // Batch embeddings
  const batchSize = 32;
  for (let i = 0; i < createdChunks.length; i += batchSize) {
    const batch = createdChunks.slice(i, i + batchSize);
    const embeddings = await embedTexts(batch.map((c) => c.content));
    for (let j = 0; j < batch.length; j++) {
      await insertEmbedding({
        chunkId: batch[j].id,
        userId: version.userId,
        versionId,
        embedding: embeddings[j],
      });
    }
  }

  const previous = await prisma.documentVersion.findMany({
    where: {
      documentId: version.documentId,
      isActive: true,
      id: { not: versionId },
    },
  });
  const previousIds = previous.map((p) => p.id);

  await prisma.$transaction(async (tx) => {
    if (previousIds.length > 0) {
      await tx.documentVersion.updateMany({
        where: { id: { in: previousIds } },
        data: { isActive: false, status: "superseded" },
      });
    }

    await tx.documentVersion.update({
      where: { id: versionId },
      data: {
        status: "ready",
        isActive: true,
        pageCount,
        errorMessage: null,
      },
    });

    await tx.document.update({
      where: { id: version.documentId },
      data: {
        status: "ready",
        activeVersionId: versionId,
      },
    });
  });

  if (previousIds.length > 0) {
    void cleanupSuperseded(previousIds);
  }
}

async function cleanupSuperseded(versionIds: string[]): Promise<void> {
  try {
    await deleteEmbeddingsForVersions(versionIds);
    await prisma.documentChunk.deleteMany({ where: { versionId: { in: versionIds } } });

    const versions = await prisma.documentVersion.findMany({ where: { id: { in: versionIds } } });
    for (const v of versions) {
      await localStorageService.delete(v.storageKey);
    }
  } catch (err) {
    console.error("Superseded cleanup failed", err);
  }
}
