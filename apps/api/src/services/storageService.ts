import fs from "fs/promises";
import path from "path";
import { env } from "../config/env";

export interface StorageService {
  save(key: string, data: Buffer): Promise<void>;
  read(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

function resolveKey(key: string): string {
  const full = path.resolve(env.uploadDir, key);
  if (!full.startsWith(path.resolve(env.uploadDir))) {
    throw new Error("Invalid storage key");
  }
  return full;
}

export const localStorageService: StorageService = {
  async save(key, data) {
    const full = resolveKey(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
  },

  async read(key) {
    return fs.readFile(resolveKey(key));
  },

  async delete(key) {
    try {
      await fs.unlink(resolveKey(key));
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err;
      }
    }
  },

  async exists(key) {
    try {
      await fs.access(resolveKey(key));
      return true;
    } catch {
      return false;
    }
  },
};

export function buildStorageKey(userId: string, documentId: string, versionId: string): string {
  return path.posix.join(userId, documentId, `${versionId}.pdf`);
}
