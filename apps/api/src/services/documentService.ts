import { randomUUID } from "crypto";
import { env } from "../config/env";
import { enqueueVersionProcessing } from "../jobs/documentProcessor";
import { validatePdfMagic } from "./pdfExtractor";
import { buildStorageKey, localStorageService } from "./storageService";
import { sha256 } from "../utils/crypto";
import { AppError } from "../utils/errors";
import { prisma } from "../utils/prisma";
import { deleteEmbeddingsForVersions } from "./embeddingStore";

function titleFromFilename(filename: string): string {
  return filename.replace(/\.pdf$/i, "").trim() || "Untitled document";
}

export async function listDocuments(userId: string) {
  return prisma.document.findMany({
    where: { userId, status: { not: "deleting" } },
    orderBy: { updatedAt: "desc" },
    include: {
      activeVersion: true,
      versions: {
        orderBy: { versionNumber: "desc" },
        take: 5,
      },
    },
  });
}

export async function getDocument(userId: string, documentId: string) {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, userId },
    include: {
      activeVersion: true,
      versions: { orderBy: { versionNumber: "desc" } },
    },
  });
  if (!doc || doc.status === "deleting") {
    throw new AppError(404, "NOT_FOUND", "Document not found");
  }
  return doc;
}

export async function createDocument(params: {
  userId: string;
  file: Express.Multer.File;
  title?: string;
}) {
  validateUpload(params.file);
  const buffer = params.file.buffer;
  validatePdfMagic(buffer);
  const checksum = sha256(buffer);

  const documentId = randomUUID();
  const versionId = randomUUID();
  const storageKey = buildStorageKey(params.userId, documentId, versionId);

  await localStorageService.save(storageKey, buffer);

  const title = params.title?.trim() || titleFromFilename(params.file.originalname);

  const doc = await prisma.document.create({
    data: {
      id: documentId,
      userId: params.userId,
      title,
      status: "processing",
      versions: {
        create: {
          id: versionId,
          userId: params.userId,
          versionNumber: 1,
          isActive: false,
          originalFilename: params.file.originalname,
          storageKey,
          checksumSha256: checksum,
          mimeType: "application/pdf",
          byteSize: buffer.length,
          status: "pending",
        },
      },
    },
    include: { versions: true },
  });

  enqueueVersionProcessing(versionId);
  return doc;
}

export async function replaceDocumentVersion(params: {
  userId: string;
  documentId: string;
  file: Express.Multer.File;
}) {
  validateUpload(params.file);
  const buffer = params.file.buffer;
  validatePdfMagic(buffer);
  const checksum = sha256(buffer);

  const doc = await getDocument(params.userId, params.documentId);

  if (doc.activeVersion?.checksumSha256 === checksum) {
    throw new AppError(409, "DUPLICATE_UPLOAD", "This file is identical to the current version");
  }

  const latest = await prisma.documentVersion.findFirst({
    where: { documentId: doc.id },
    orderBy: { versionNumber: "desc" },
  });
  const versionNumber = (latest?.versionNumber ?? 0) + 1;
  const versionId = randomUUID();
  const storageKey = buildStorageKey(params.userId, doc.id, versionId);

  await localStorageService.save(storageKey, buffer);

  const version = await prisma.documentVersion.create({
    data: {
      id: versionId,
      documentId: doc.id,
      userId: params.userId,
      versionNumber,
      isActive: false,
      originalFilename: params.file.originalname,
      storageKey,
      checksumSha256: checksum,
      mimeType: "application/pdf",
      byteSize: buffer.length,
      status: "pending",
    },
  });

  await prisma.document.update({
    where: { id: doc.id },
    data: { status: "processing" },
  });

  enqueueVersionProcessing(versionId);
  return { document: doc, version };
}

export async function getDocumentStatus(userId: string, documentId: string) {
  const doc = await getDocument(userId, documentId);
  const activeOrLatest =
    doc.activeVersion ??
    (await prisma.documentVersion.findFirst({
      where: { documentId },
      orderBy: { versionNumber: "desc" },
    }));

  return {
    id: doc.id,
    status: doc.status,
    activeVersionId: doc.activeVersionId,
    latestVersion: activeOrLatest
      ? {
          id: activeOrLatest.id,
          status: activeOrLatest.status,
          versionNumber: activeOrLatest.versionNumber,
          errorMessage: activeOrLatest.errorMessage,
          pageCount: activeOrLatest.pageCount,
        }
      : null,
  };
}

export async function deleteDocument(userId: string, documentId: string): Promise<void> {
  const doc = await getDocument(userId, documentId);

  await prisma.document.update({
    where: { id: doc.id },
    data: { status: "deleting", activeVersionId: null },
  });

  const versions = await prisma.documentVersion.findMany({ where: { documentId: doc.id } });
  const versionIds = versions.map((v) => v.id);

  try {
    // Detach citations first
    await prisma.messageCitation.updateMany({
      where: { documentId: doc.id },
      data: { chunkId: null },
    });

    await deleteEmbeddingsForVersions(versionIds);
    await prisma.documentChunk.deleteMany({ where: { documentId: doc.id } });

    for (const v of versions) {
      await localStorageService.delete(v.storageKey);
    }

    await prisma.documentVersion.deleteMany({ where: { documentId: doc.id } });
    await prisma.conversationDocument.deleteMany({ where: { documentId: doc.id } });
    await prisma.document.delete({ where: { id: doc.id } });
  } catch (err) {
    console.error("Delete failed, leaving deleting status", err);
    throw new AppError(500, "DELETE_FAILED", "Failed to permanently delete document; will retry");
  }
}

function validateUpload(file: Express.Multer.File): void {
  if (!file) {
    throw new AppError(400, "FILE_REQUIRED", "PDF file is required");
  }
  if (file.size > env.maxUploadBytes) {
    throw new AppError(413, "FILE_TOO_LARGE", `Max upload size is ${env.maxUploadBytes} bytes`);
  }
  const nameOk = file.originalname.toLowerCase().endsWith(".pdf");
  const mimeOk =
    file.mimetype === "application/pdf" ||
    file.mimetype === "application/octet-stream" ||
    !file.mimetype;
  if (!nameOk || !mimeOk) {
    throw new AppError(400, "INVALID_FILE", "Only PDF files are supported");
  }
}
