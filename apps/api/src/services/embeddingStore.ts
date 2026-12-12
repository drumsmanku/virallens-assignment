import { prisma } from "../utils/prisma";

function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}

export async function insertEmbedding(params: {
  chunkId: string;
  userId: string;
  versionId: string;
  embedding: number[];
}): Promise<void> {
  const vector = toVectorLiteral(params.embedding);
  await prisma.$executeRawUnsafe(
    `INSERT INTO chunk_embeddings (chunk_id, user_id, version_id, embedding, created_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::vector, NOW())
     ON CONFLICT (chunk_id) DO UPDATE SET embedding = EXCLUDED.embedding`,
    params.chunkId,
    params.userId,
    params.versionId,
    vector
  );
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  versionId: string;
  content: string;
  pageStart: number;
  pageEnd: number;
  score: number;
  documentTitle: string;
}

export async function similaritySearch(params: {
  userId: string;
  versionIds: string[];
  embedding: number[];
  topK: number;
  threshold: number;
}): Promise<RetrievedChunk[]> {
  if (params.versionIds.length === 0) return [];

  const vector = toVectorLiteral(params.embedding);
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      chunk_id: string;
      document_id: string;
      version_id: string;
      content: string;
      page_start: number;
      page_end: number;
      score: number;
      document_title: string;
    }>
  >(
    `SELECT
       c.id AS chunk_id,
       c.document_id,
       c.version_id,
       c.content,
       c.page_start,
       c.page_end,
       1 - (e.embedding <=> $1::vector) AS score,
       d.title AS document_title
     FROM chunk_embeddings e
     JOIN document_chunks c ON c.id = e.chunk_id
     JOIN documents d ON d.id = c.document_id
     JOIN document_versions v ON v.id = c.version_id
     WHERE e.user_id = $2::uuid
       AND v.is_active = true
       AND e.version_id = ANY($3::uuid[])
       AND 1 - (e.embedding <=> $1::vector) >= $4
     ORDER BY e.embedding <=> $1::vector
     LIMIT $5`,
    vector,
    params.userId,
    params.versionIds,
    params.threshold,
    params.topK
  );

  return rows.map((r) => ({
    chunkId: r.chunk_id,
    documentId: r.document_id,
    versionId: r.version_id,
    content: r.content,
    pageStart: r.page_start,
    pageEnd: r.page_end,
    score: Number(r.score),
    documentTitle: r.document_title,
  }));
}

export async function deleteEmbeddingsForVersions(versionIds: string[]): Promise<void> {
  if (versionIds.length === 0) return;
  await prisma.$executeRawUnsafe(
    `DELETE FROM chunk_embeddings WHERE version_id = ANY($1::uuid[])`,
    versionIds
  );
}
