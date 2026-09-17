/**
 * jsonStore locally; on Vercel, the same JSON in Blob when a token is set
 * so user accounts survive cold starts. Without a token the file store is
 * used (ephemeral on serverless).
 *
 * Blob mutations share the same globalThis queue as jsonStore so Vite HMR
 * cannot interleave two graphs. A missing blob (404) is empty state; any
 * other error throws so a 503 cannot persist `seed()` and wipe UUIDs.
 */
import { jsonStore, type JsonStoreOptions } from "./jsonStore";
import { env } from "./env";

type Store<T extends object> = ReturnType<typeof jsonStore<T>>;

type GlobalQueues = typeof globalThis & {
  __fcknovexJsonStoreQueues?: Map<string, Promise<unknown>>;
};

function enqueue<R>(key: string, job: () => Promise<R>): Promise<R> {
  const g = globalThis as GlobalQueues;
  const queues = (g.__fcknovexJsonStoreQueues ??= new Map());
  const run = (queues.get(key) ?? Promise.resolve()).then(job, job);
  queues.set(
    key,
    run.then(
      () => undefined,
      () => undefined
    )
  );
  return run;
}

export function durableStore<T extends object>(
  filename: string,
  seed: () => T,
  options: JsonStoreOptions<T> = {}
): Store<T> {
  if (!env.blobToken) return jsonStore(filename, seed, options);
  return blobJsonStore(filename, seed, options);
}

function blobJsonStore<T extends object>(
  pathname: string,
  seed: () => T,
  options: JsonStoreOptions<T>
): Store<T> {
  const queueKey = `blob:${pathname}`;

  async function load(): Promise<T> {
    const url = `https://blob.vercel-storage.com/${encodeURIComponent(pathname)}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${env.blobToken}`,
        "x-api-version": "7",
      },
    });
    if (res.status === 404) return seed();
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`blob load failed ${res.status} ${text}`.trim());
    }
    return { ...seed(), ...((await res.json()) as Partial<T>) };
  }

  async function persist(state: T): Promise<void> {
    const url = `https://blob.vercel-storage.com/${encodeURIComponent(pathname)}?access=private&allowOverwrite=true&addRandomSuffix=false`;
    const res = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${env.blobToken}`,
        "x-api-version": "7",
        "content-type": "application/json",
      },
      body: JSON.stringify(state),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`blob persist failed ${res.status} ${text}`.trim());
    }
  }

  function mutate<R>(fn: (state: T) => R | Promise<R>): Promise<R> {
    return enqueue(queueKey, async () => {
      const state = await load();
      const before = JSON.stringify(state);
      const result = await fn(state);
      const latest = options.merge ? await load() : state;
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
