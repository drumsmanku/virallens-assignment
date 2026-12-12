import { env } from "../config/env";
import { similaritySearch, RetrievedChunk } from "./embeddingStore";
import { embedQuery, groundedAnswer } from "./openaiService";
import { prisma } from "../utils/prisma";

export async function resolveActiveVersionIds(userId: string, documentIds?: string[]): Promise<string[]> {
  const versions = await prisma.documentVersion.findMany({
    where: {
      userId,
      isActive: true,
      status: "ready",
      ...(documentIds && documentIds.length > 0 ? { documentId: { in: documentIds } } : {}),
    },
    select: { id: true },
  });
  return versions.map((v) => v.id);
}

export async function answerQuestion(params: {
  userId: string;
  question: string;
  documentIds?: string[];
}): Promise<{
  content: string;
  refusal: boolean;
  citations: RetrievedChunk[];
}> {
  const versionIds = await resolveActiveVersionIds(params.userId, params.documentIds);
  if (versionIds.length === 0) {
    return {
      content: "I could not find this in your uploaded documents. Upload a document and wait until it is ready.",
      refusal: true,
      citations: [],
    };
  }

  const queryEmbedding = await embedQuery(params.question);
  let retrieved = await similaritySearch({
    userId: params.userId,
    versionIds,
    embedding: queryEmbedding,
    topK: env.retrievalTopK,
    threshold: env.similarityThreshold,
  });

  // Soft fallback for short/noisy PDFs where absolute scores stay low
  if (retrieved.length === 0) {
    retrieved = await similaritySearch({
      userId: params.userId,
      versionIds,
      embedding: queryEmbedding,
      topK: Math.min(3, env.retrievalTopK),
      threshold: 0.05,
    });
  }

  if (retrieved.length === 0) {
    return {
      content: "I could not find this in your uploaded documents.",
      refusal: true,
      citations: [],
    };
  }

  const sources = retrieved.map((r, i) => ({
    index: i + 1,
    label: `${r.documentTitle} (p.${r.pageStart}${r.pageEnd !== r.pageStart ? `-${r.pageEnd}` : ""})`,
    text: r.content,
  }));

  const result = await groundedAnswer(params.question, sources);

  const citations = result.refusal
    ? []
    : result.usedSourceIndexes.length > 0
      ? result.usedSourceIndexes
          .map((idx) => retrieved[idx - 1])
          .filter(Boolean)
      : retrieved.slice(0, 3);

  return {
    content: result.content,
    refusal: result.refusal,
    citations,
  };
}
