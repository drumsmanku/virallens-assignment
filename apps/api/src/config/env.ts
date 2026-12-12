import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });
dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.API_PORT ?? 4000),
  databaseUrl: required("DATABASE_URL", "postgresql://virallens:virallens@localhost:5432/virallens?schema=public"),
  jwtSecret: required("JWT_SECRET", "dev-secret-change-in-production-please"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "7d",
  cookieSecure: process.env.COOKIE_SECURE === "true",
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  openaiChatModel: process.env.OPENAI_CHAT_MODEL ?? "gpt-4o-mini",
  openaiEmbeddingModel: process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small",
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : path.resolve(__dirname, "../../../../data/uploads"),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES ?? 25 * 1024 * 1024),
  maxPdfPages: Number(process.env.MAX_PDF_PAGES ?? 200),
  // text-embedding-3-small cosine scores are often ~0.15–0.45 for short/noisy PDFs
  similarityThreshold: Number(process.env.SIMILARITY_THRESHOLD ?? 0.12),
  retrievalTopK: Number(process.env.RETRIEVAL_TOP_K ?? 8),
};

export const COOKIE_NAME = "virallens_token";
