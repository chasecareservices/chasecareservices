import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

const cache = new Map<string, Promise<Buffer | null>>();

/**
 * A file from /public (e.g. "/logo-512.png"). Read from disk when the server has it; otherwise
 * fetched from the site itself (on Vercel, public files are served separately from server code).
 */
export function publicAsset(file: string, origin: string): Promise<Buffer | null> {
  if (!/^\/[A-Za-z0-9/_.-]+$/.test(file) || file.includes("..")) return Promise.resolve(null);
  let hit = cache.get(file);
  if (!hit) {
    hit = readFile(path.join(process.cwd(), "public", file))
      .catch(async () => {
        const res = await fetch(new URL(file, origin)).catch(() => null);
        return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
      })
      .then((b) => {
        if (!b) cache.delete(file);
        return b;
      });
    cache.set(file, hit);
  }
  return hit;
}

export const dataUri = (bytes: Buffer, mime: string) => `data:${mime};base64,${bytes.toString("base64")}`;
