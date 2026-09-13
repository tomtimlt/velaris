/**
 * Small persisted JSON store shared by alerts/backtests/presets.
 *
 * Module-level cache; a missing or corrupt file reads as `seed()`, merged
 * under any keys a partial on-disk file does have. Writes are serialised
 * through a promise queue, so two mutations in the same tick can't
 * interleave, and each write goes to a tmp file then renames over the real
 * one, so a crash mid-write leaves the previous file intact.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

function dataDir() {
  // Vercel's serverless filesystem is read-only except /tmp.
  if (process.env.VERCEL) return join(tmpdir(), "fcknovex-data");
  return join(process.cwd(), ".data");
}

export function jsonStore<T extends object>(filename: string, seed: () => T) {
  const file = join(dataDir(), filename);
  let cache: T | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  async function load(): Promise<T> {
    if (cache) return cache;
    try {
      const raw = await readFile(file, "utf8");
      cache = { ...seed(), ...(JSON.parse(raw) as Partial<T>) };
    } catch {
      // Missing or unreadable file is the empty state, not an error: a
      // fresh install has nothing saved yet.
      cache = seed();
    }
    return cache;
  }

  async function persist(state: T): Promise<void> {
    await mkdir(dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(state, null, 2), "utf8");
    await rename(tmp, file);
  }

  /** Runs `fn` against the state and persists it, unless `fn` throws. */
  function mutate<R>(fn: (state: T) => R | Promise<R>): Promise<R> {
    const run = queue.then(async () => {
      const state = await load();
      const result = await fn(state);
      await persist(state);
      return result;
    });
    // Keep the chain alive even if this link rejects, or one failed write
    // would wedge every later mutation behind it.
    queue = run.catch(() => undefined);
    return run;
  }

  return { load, persist, mutate };
}
