import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  createConversation,
  createConversationSchema,
  deleteConversation,
  getConversation,
  listConversations,
  postMessage,
  postMessageSchema,
} from "../services/conversationService";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const conversations = await listConversations(req.user!.sub);
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  validate(z.object({ body: createConversationSchema })),
  async (req, res, next) => {
    try {
      const conversation = await createConversation(req.user!.sub, req.body);
      res.status(201).json({ conversation });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  "/:id",
  validate(z.object({ params: z.object({ id: z.string().uuid() }) })),
  async (req, res, next) => {
    try {
      const conversation = await getConversation(req.user!.sub, req.params.id);
      res.json({ conversation });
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
      await deleteConversation(req.user!.sub, req.params.id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/:id/messages",
  validate(
    z.object({
      params: z.object({ id: z.string().uuid() }),
      body: postMessageSchema,
    })
  ),
  async (req, res, next) => {
    try {
      const result = await postMessage(req.user!.sub, req.params.id, req.body.content);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
