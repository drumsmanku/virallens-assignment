import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { env } from "../config/env";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createDocument,
  deleteDocument,
  getDocument,
  getDocumentStatus,
  listDocuments,
  replaceDocumentVersion,
} from "../services/documentService";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadBytes, files: 1 },
});

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const documents = await listDocuments(req.user!.sub);
    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

router.post("/", upload.single("file"), async (req, res, next) => {
  try {
    const title = typeof req.body.title === "string" ? req.body.title : undefined;
    const document = await createDocument({
      userId: req.user!.sub,
      file: req.file as Express.Multer.File,
      title,
    });
    res.status(202).json({ document });
  } catch (err) {
    next(err);
  }
});

router.get(
  "/:id",
  validate(z.object({ params: z.object({ id: z.string().uuid() }) })),
  async (req, res, next) => {
    try {
      const document = await getDocument(req.user!.sub, req.params.id);
      res.json({ document });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/:id/status",
  validate(z.object({ params: z.object({ id: z.string().uuid() }) })),
  async (req, res, next) => {
    try {
      const status = await getDocumentStatus(req.user!.sub, req.params.id);
      res.json(status);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/:id/versions",
  validate(z.object({ params: z.object({ id: z.string().uuid() }) })),
  upload.single("file"),
  async (req, res, next) => {
    try {
      const result = await replaceDocumentVersion({
        userId: req.user!.sub,
        documentId: req.params.id,
        file: req.file as Express.Multer.File,
      });
      res.status(202).json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  "/:id",
  validate(z.object({ params: z.object({ id: z.string().uuid() }) })),
  async (req, res, next) => {
    try {
      await deleteDocument(req.user!.sub, req.params.id);
      res.status(202).json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
