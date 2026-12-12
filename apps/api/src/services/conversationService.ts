import { z } from "zod";
import { AppError } from "../utils/errors";
import { prisma } from "../utils/prisma";
import { answerQuestion } from "./ragService";

export const createConversationSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  documentIds: z.array(z.string().uuid()).optional(),
});

export const postMessageSchema = z.object({
  content: z.string().min(1).max(4000),
});

export async function listConversations(userId: string) {
  return prisma.conversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: {
      documents: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });
}

export async function createConversation(
  userId: string,
  input: z.infer<typeof createConversationSchema>
) {
  if (input.documentIds?.length) {
    const owned = await prisma.document.count({
      where: { id: { in: input.documentIds }, userId, status: "ready" },
    });
    if (owned !== input.documentIds.length) {
      throw new AppError(400, "INVALID_DOCUMENTS", "One or more documents are invalid or not ready");
    }
  }

  return prisma.conversation.create({
    data: {
      userId,
      title: input.title ?? "New conversation",
      documents: input.documentIds?.length
        ? {
            create: input.documentIds.map((documentId) => ({ documentId })),
          }
        : undefined,
    },
    include: { documents: true },
  });
}

export async function getConversation(userId: string, conversationId: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, userId },
    include: {
      documents: true,
      messages: {
        orderBy: { createdAt: "asc" },
        include: { citations: true },
      },
    },
  });
  if (!conversation) {
    throw new AppError(404, "NOT_FOUND", "Conversation not found");
  }
  return conversation;
}

export async function deleteConversation(userId: string, conversationId: string) {
  const result = await prisma.conversation.deleteMany({
    where: { id: conversationId, userId },
  });
  if (result.count === 0) {
    throw new AppError(404, "NOT_FOUND", "Conversation not found");
  }
}

export async function postMessage(userId: string, conversationId: string, content: string) {
  const conversation = await getConversation(userId, conversationId);
  const documentIds = conversation.documents.map((d) => d.documentId);

  const userMessage = await prisma.message.create({
    data: {
      conversationId,
      userId,
      role: "user",
      content,
    },
  });

  // Auto-title from first message
  if (conversation.title === "New conversation") {
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { title: content.slice(0, 80) },
    });
  }

  const answer = await answerQuestion({
    userId,
    question: content,
    documentIds: documentIds.length ? documentIds : undefined,
  });

  const assistantMessage = await prisma.message.create({
    data: {
      conversationId,
      userId,
      role: "assistant",
      content: answer.content,
      refusal: answer.refusal,
      citations: {
        create: answer.citations.map((c) => ({
          chunkId: c.chunkId,
          documentId: c.documentId,
          versionId: c.versionId,
          documentTitle: c.documentTitle,
          pageStart: c.pageStart,
          pageEnd: c.pageEnd,
          snippet: c.content.slice(0, 500),
          score: c.score,
        })),
      },
    },
    include: { citations: true },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() },
  });

  return { userMessage, assistantMessage };
}
