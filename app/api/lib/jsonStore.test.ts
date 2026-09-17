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

    await store.mutate(s => {
      s.items.push("a");
    });

    // A second store instance re-reading from disk sees the write.
    const reread = jsonStore<State>("x.json", () => ({ items: [] }));
    expect((await reread.load()).items).toEqual(["a"]);
  });

  it("merges a partial on-disk file under the seed's keys", async () => {
    const store = jsonStore<State & { extra: number }>("y.json", () => ({
      items: [],
      extra: 7,
    }));
    await store.mutate(s => {
      s.items.push("kept");
      // Simulate an older file written before `extra` existed by deleting it.
      delete (s as Partial<typeof s>).extra;
    });

    const reread = jsonStore<State & { extra: number }>("y.json", () => ({
      items: [],
      extra: 7,
    }));
    const state = await reread.load();
    expect(state.items).toEqual(["kept"]);
    expect(state.extra).toBe(7);
  });

  it("serialises concurrent mutations instead of interleaving them", async () => {
    const store = jsonStore<State>("z.json", () => ({ items: [] }));
    await Promise.all([
      store.mutate(s => void s.items.push("1")),
      store.mutate(s => void s.items.push("2")),
      store.mutate(s => void s.items.push("3")),
    ]);
    expect((await store.load()).items.sort()).toEqual(["1", "2", "3"]);
  });

  it("does not let a stale second instance wipe users minted by the first", async () => {
    const admin = jsonStore<State>("users.json", () => ({ items: [] }));
    const heartbeat = jsonStore<State>("users.json", () => ({ items: [] }));

    // Same situation as Vite HMR / two API graphs: both instances have already
    // loaded the empty file, then the admin mints a UUID while a heartbeat
    // later writes from the other instance's memory.
    await admin.load();
    await heartbeat.load();
    await admin.mutate(s => void s.items.push("minted"));
    await heartbeat.mutate(s => void s.items.push("heartbeat"));

    expect((await admin.load()).items.sort()).toEqual(["heartbeat", "minted"]);
  });

  it("keeps both writes when two instances mutate at the same time", async () => {
    const a = jsonStore<State>("race.json", () => ({ items: [] }));
    const b = jsonStore<State>("race.json", () => ({ items: [] }));
    await a.mutate(s => void s.items.push("kept"));

    await Promise.all([
      a.mutate(s => void s.items.push("one")),
      b.mutate(s => void s.items.push("two")),
    ]);

    expect((await a.load()).items.sort()).toEqual(["kept", "one", "two"]);
  });

  it("does not treat a corrupt file as an empty store that can overwrite it", async () => {
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(".data", { recursive: true });
    await writeFile(join(".data", "broken.json"), "{not-json", "utf8");

    const store = jsonStore<State>("broken.json", () => ({ items: [] }));
    await expect(store.load()).rejects.toThrow();
    await expect(store.mutate(s => void s.items.push("x"))).rejects.toThrow();
  });

  it("does not persist a no-op mutation over an existing file", async () => {
    const writer = jsonStore<State>("noop.json", () => ({ items: [] }));
    await writer.mutate(s => void s.items.push("kept"));

    const stale = jsonStore<State>("noop.json", () => ({ items: [] }));
    await stale.mutate(() => undefined);

    expect((await writer.load()).items).toEqual(["kept"]);
  });

  it("merges a local mutation onto a newer disk snapshot", async () => {
    const merge = (latest: State, local: State): State => ({
      items: [...new Set([...latest.items, ...local.items])],
    });
    const a = jsonStore<State>("merge.json", () => ({ items: [] }), { merge });
    const b = jsonStore<State>("merge.json", () => ({ items: [] }), { merge });
    await a.mutate(s => void s.items.push("disk"));
    await b.mutate(s => void s.items.push("local"));
    expect((await a.load()).items.sort()).toEqual(["disk", "local"]);
  });
});
