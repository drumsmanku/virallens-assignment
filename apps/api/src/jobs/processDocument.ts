import { prisma } from "../utils/prisma";
import { localStorageService } from "../services/storageService";
import { extractPdfPages } from "../services/pdfExtractor";
import { chunkPages } from "../services/chunker";
import { embedTexts } from "../services/openaiService";
import { isAppError } from "../utils/errors";

const queue: string[] = [];
let running = false;

export function enqueueProcessVersion(versionId: string) {
  queue.push(versionId);
  void drain();
}

async function drain() {
  if (running) return;
  running = true;
  while (queue.length) {
    const versionId = queue.shift()!;
    try {
      await processVersion(versionId);
    } catch (err) {
      console.error(`Failed processing version ${versionId}`, err);
    }
  }
  running = false;
}

export async function processVersion(versionId: string) {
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

  try {
    const buffer = await localStorageService.read(version.storageKey);
    const { pages, pageCount } = await extractPdfPages(buffer);
    const chunks = chunkPages(pages);

    // Embed in batches of 32
    const embeddings: number[][] = [];
    const batchSize = 32;
    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize).map((c) => c.content);
      const vectors = await embedTexts(batch);
      embeddings.push(...vectors);
    }

    await prisma.$transaction(async (tx) => {
      // Create chunks
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const created = await tx.documentChunk.create({
          data: {
            versionId,
            documentId: version.documentId,
            userId: version.userId,
            chunkIndex: chunk.chunkIndex,
            content: chunk.content,
            tokenCount: chunk.tokenCount,
            pageStart: chunk.pageStart,
            pageEnd: chunk.pageEnd,
            contentType: chunk.contentType,
          },
        });

        const vectorLiteral = `[${embeddings[i].join(",")}]`;
        await tx.$executeRawUnsafe(
          `INSERT INTO chunk_embeddings (chunk_id, user_id, version_id, embedding, created_at)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::vector, NOW())`,
          created.id,
          version.userId,
          versionId,
          vectorLiteral
        );
      }

      // Supersede previous active version
      const previousActive = await tx.documentVersion.findMany({
        where: {
          documentId: version.documentId,
          isActive: true,
          id: { not: versionId },
        },
      });

      for (const prev of previousActive) {
        await tx.documentVersion.update({
          where: { id: prev.id },
          data: { isActive: false, status: "superseded" },
        });
      }

      await tx.documentVersion.update({
        where: { id: versionId },
        data: {
          status: "ready",
          isActive: true,
          pageCount,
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

    // Cleanup superseded version chunks/embeddings/files asynchronously (best effort)
    const superseded = await prisma.documentVersion.findMany({
      where: {
        documentId: version.documentId,
        status: "superseded",
        id: { not: versionId },
      },
    });
    for (const prev of superseded) {
      await cleanupVersionVectors(prev.id);
      // Keep file for audit? Plan says delete old files after supersede
      await localStorageService.delete(prev.storageKey);
    }
  } catch (err) {
    const message = isAppError(err)
      ? err.message
      : err instanceof Error
        ? err.message
        : "Processing failed";
    await prisma.documentVersion.update({
      where: { id: versionId },
      data: { status: "failed", errorMessage: message },
    });
    await prisma.document.update({
      where: { id: version.documentId },
      data: { status: "failed" },
    });
    throw err;
  }
}

async function cleanupVersionVectors(versionId: string) {
  const chunks = await prisma.documentChunk.findMany({
    where: { versionId },
    select: { id: true },
  });
  const ids = chunks.map((c) => c.id);
  if (!ids.length) return;

  await prisma.$transaction(async (tx) => {
    await tx.messageCitation.updateMany({
      where: { chunkId: { in: ids } },
      data: { chunkId: null },
    });
    await tx.$executeRawUnsafe(
      `DELETE FROM chunk_embeddings WHERE version_id = $1::uuid`,
      versionId
    );
    await tx.documentChunk.deleteMany({ where: { versionId } });
  });
}
