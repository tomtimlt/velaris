import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { jsonStore } from "./jsonStore";

type State = { items: string[] };

let dir: string;
let originalCwd: string;

beforeEach(async () => {
  originalCwd = process.cwd();
  dir = await mkdtemp(join(tmpdir(), "jsonstore-test-"));
  process.chdir(dir);
});

afterEach(async () => {
  process.chdir(originalCwd);
  await rm(dir, { recursive: true, force: true });
});

describe("jsonStore", () => {
  it("reads the seed when no file exists yet, then persists a mutation", async () => {
    const store = jsonStore<State>("x.json", () => ({ items: [] }));
    expect((await store.load()).items).toEqual([]);

    await store.mutate((s) => {
      s.items.push("a");
    });

    // A second store instance re-reading from disk sees the write.
    const reread = jsonStore<State>("x.json", () => ({ items: [] }));
    expect((await reread.load()).items).toEqual(["a"]);
  });

  it("merges a partial on-disk file under the seed's keys", async () => {
    const store = jsonStore<State & { extra: number }>("y.json", () => ({ items: [], extra: 7 }));
    await store.mutate((s) => {
      s.items.push("kept");
      // Simulate an older file written before `extra` existed by deleting it.
      delete (s as Partial<typeof s>).extra;
    });

    const reread = jsonStore<State & { extra: number }>("y.json", () => ({ items: [], extra: 7 }));
    const state = await reread.load();
    expect(state.items).toEqual(["kept"]);
    expect(state.extra).toBe(7);
  });

  it("serialises concurrent mutations instead of interleaving them", async () => {
    const store = jsonStore<State>("z.json", () => ({ items: [] }));
    await Promise.all([
      store.mutate((s) => void s.items.push("1")),
      store.mutate((s) => void s.items.push("2")),
      store.mutate((s) => void s.items.push("3")),
    ]);
    expect((await store.load()).items.sort()).toEqual(["1", "2", "3"]);
  });
});
