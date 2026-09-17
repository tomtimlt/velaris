/**
 * Small persisted JSON store shared by alerts/backtests/presets/accounts.
 *
 * Writes for a given file are serialised on `globalThis` so Vite HMR (which
 * reloads this module and creates a fresh store object) cannot interleave
 * with an older instance. Each mutation re-reads the file — the previous
 * in-memory cache was the admin UUID flicker: one graph listed an empty or
 * stale table, then persisted it and wiped the UUIDs minted by the other.
 *
 * Each write goes to a unique tmp file then renames over the real one, so a
 * crash mid-write leaves the previous file intact.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

type Errno = { code?: string };

type GlobalQueues = typeof globalThis & {
  __fcknovexJsonStoreQueues?: Map<string, Promise<unknown>>;
};

function dataDir() {
  // Vercel's serverless filesystem is read-only except /tmp.
  if (process.env.VERCEL) return join(tmpdir(), "fcknovex-data");
  return join(process.cwd(), ".data");
}

function isEnoent(err: unknown): boolean {
  return (
    typeof err === "object" && err !== null && (err as Errno).code === "ENOENT"
  );
}

/** Shared across HMR-reloaded copies of this module. */
function enqueue<R>(path: string, job: () => Promise<R>): Promise<R> {
  const g = globalThis as GlobalQueues;
  const queues = (g.__fcknovexJsonStoreQueues ??= new Map());
  const run = (queues.get(path) ?? Promise.resolve()).then(job, job);
  queues.set(
    path,
    run.then(
      () => undefined,
      () => undefined
    )
  );
  return run;
}

export type JsonStoreOptions<T extends object> = {
  /** Re-read disk after `fn` and combine so a stale snapshot cannot wipe data. */
  merge?: (latest: T, local: T) => T;
};

export function jsonStore<T extends object>(
  filename: string,
  seed: () => T,
  options: JsonStoreOptions<T> = {}
) {
  const file = () => join(dataDir(), filename);

  async function readFromDisk(): Promise<T> {
    const path = file();
    try {
      const raw = await readFile(path, "utf8");
      return { ...seed(), ...(JSON.parse(raw) as Partial<T>) };
    } catch (err) {
      // Missing file is the empty state. Anything else (corrupt JSON, EIO)
      // must not be cached as `seed()` or the next persist wipes real data.
      if (isEnoent(err)) return seed();
      throw err;
    }
  }

  async function load(): Promise<T> {
    return readFromDisk();
  }

  async function persist(state: T): Promise<void> {
    const path = file();
    await mkdir(dirname(path), { recursive: true });
    const tmp = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    await writeFile(tmp, JSON.stringify(state, null, 2), "utf8");
    await rename(tmp, path);
  }

  /** Runs `fn` against a fresh disk snapshot and persists it, unless `fn` throws. */
  function mutate<R>(fn: (state: T) => R | Promise<R>): Promise<R> {
    return enqueue(file(), async () => {
      const state = await readFromDisk();
      const before = JSON.stringify(state);
      const result = await fn(state);
      const latest = options.merge ? await readFromDisk() : state;
      const next = options.merge ? options.merge(latest, state) : state;
      if (JSON.stringify(next) === before && JSON.stringify(state) === before) {
        return result;
      }
      await persist(next);
      return result;
    });
  }

  return { load, persist, mutate };
}
