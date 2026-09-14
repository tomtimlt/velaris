/**
 * jsonStore locally; on Vercel, the same JSON in Blob when a token is set
 * so user accounts survive cold starts. Without a token the file store is
 * used (ephemeral on serverless).
 */
import { jsonStore } from "./jsonStore";
import { env } from "./env";

type Store<T extends object> = ReturnType<typeof jsonStore<T>>;

export function durableStore<T extends object>(filename: string, seed: () => T): Store<T> {
  if (!env.blobToken) return jsonStore(filename, seed);
  return blobJsonStore(filename, seed);
}

function blobJsonStore<T extends object>(pathname: string, seed: () => T): Store<T> {
  let queue: Promise<unknown> = Promise.resolve();

  async function load(): Promise<T> {
    try {
      const url = `https://blob.vercel-storage.com/${encodeURIComponent(pathname)}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${env.blobToken}`,
          "x-api-version": "7",
        },
      });
      if (!res.ok) return seed();
      return { ...seed(), ...((await res.json()) as Partial<T>) };
    } catch {
      return seed();
    }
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
    const run = queue.then(async () => {
      const state = await load();
      const result = await fn(state);
      await persist(state);
      return result;
    });
    queue = run.catch(() => undefined);
    return run;
  }

  return { load, persist, mutate };
}