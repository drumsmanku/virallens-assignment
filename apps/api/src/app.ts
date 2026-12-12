import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import authRoutes from "./routes/auth";
import documentRoutes from "./routes/documents";
import conversationRoutes from "./routes/conversations";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Too many auth attempts" } },
  });

  const uploadLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Upload rate limit exceeded" } },
  });

  const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Chat rate limit exceeded" } },
  });

  app.get("/api/v1/health", (_req, res) => {
    res.json({ ok: true, service: "virallens-api" });
  });

  app.use("/api/v1/auth", authLimiter, authRoutes);
  // Only limit mutating uploads — not list/get/status polling
  app.use("/api/v1/documents", (req, res, next) => {
    if (req.method === "POST") {
      return uploadLimiter(req, res, next);
    }
    return next();
  }, documentRoutes);
  app.use("/api/v1/conversations", chatLimiter, conversationRoutes);

  app.use(errorHandler);
  return app;
}
