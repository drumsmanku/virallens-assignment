import { Router } from "express";
import { z } from "zod";
import { COOKIE_NAME, env } from "../config/env";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { authCredentialsSchema, login, publicUser, signup } from "../services/authService";
import { prisma } from "../utils/prisma";

const router = Router();

const credentialsBody = z.object({ body: authCredentialsSchema });

function setAuthCookie(res: import("express").Response, token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

router.post("/signup", validate(credentialsBody), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof authCredentialsSchema>;
    const { user, token } = await signup(email, password);
    setAuthCookie(res, token);
    res.status(201).json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/login", validate(credentialsBody), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof authCredentialsSchema>;
    const { user, token } = await login(email, password);
    setAuthCookie(res, token);
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: "/" });
  res.json({ ok: true });
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.sub } });
    if (!user) {
      res.clearCookie(COOKIE_NAME, { path: "/" });
      return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "User not found" } });
    }
    res.json({ user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

export default router;
