import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";
import { hashPassword, verifyPassword } from "../utils/crypto";
import { AppError } from "../utils/errors";
import { prisma } from "../utils/prisma";
import { AuthPayload } from "../middleware/auth";

export const authCredentialsSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(128),
});

export async function signup(email: string, password: string) {
  const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (existing) {
    throw new AppError(409, "EMAIL_TAKEN", "An account with this email already exists");
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      email: email.toLowerCase(),
      passwordHash,
    },
  });

  return { user, token: signToken(user.id, user.email) };
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  return { user, token: signToken(user.id, user.email) };
}

export function signToken(userId: string, email: string): string {
  const payload: AuthPayload = { sub: userId, email };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as jwt.SignOptions);
}

export function publicUser(user: { id: string; email: string }) {
  return { id: user.id, email: user.email };
}
