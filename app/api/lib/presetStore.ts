/**
 * Persistence for saved view presets: a name plus the set of sidebar items
 * that preset keeps hidden. Same JSON-file contract as alertStore — nothing
 * here has ever wired the MySQL scaffolding in db/, and a single-machine
 * terminal shouldn't need one provisioned to remember a layout.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type StoredPreset = {
  id: string;
  name: string;
  /** Nav item paths (src/lib/nav.ts) hidden while this preset is applied. */
  hiddenPaths: string[];
  createdAt: string;
};

const FILE = join(process.cwd(), ".data", "presets.json");
const LEGACY_USERS_FILE = join(process.cwd(), ".data", "users.json");

type State = { presets: StoredPreset[] };

let cache: State | null = null;
/** Serialises writes: two mutations in the same tick must not interleave. */
let queue: Promise<unknown> = Promise.resolve();

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * First run: adopt the old login profiles (their display name became the
 * preset name, their hidden nav paths the preset's), else seed one clean
 * preset so the terminal always has something to apply.
 */
async function seedState(): Promise<State> {
  try {
    const raw = await readFile(LEGACY_USERS_FILE, "utf8");
    const parsed = JSON.parse(raw) as {
      users?: { displayName?: string; hiddenNavPaths?: string[] }[];
    };
    const presets = (parsed.users ?? [])
      .filter((u) => Array.isArray(u.hiddenNavPaths))
      .map((u) => ({
        id: makeId(),
        name: (u.displayName ?? "").trim() || "Default",
        hiddenPaths: u.hiddenNavPaths as string[],
        createdAt: new Date().toISOString(),
      }));
    if (presets.length > 0) return { presets };
  } catch {
    // No or unreadable legacy file — fall through to the blank seed.
  }
  return {
    presets: [{ id: "default", name: "Default", hiddenPaths: [], createdAt: new Date().toISOString() }],
  };
}

async function load(): Promise<State> {
  if (cache) return cache;
  try {
    const raw = await readFile(FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<State>;
    cache = { presets: parsed.presets ?? [] };
    if (cache.presets.length === 0) {
      cache = await seedState();
      await persist(cache);
    }
  } catch {
    cache = await seedState();
    await persist(cache);
  }
  return cache;
}

async function persist(state: State): Promise<void> {
  await mkdir(dirname(FILE), { recursive: true });
  // Written aside then renamed: a crash mid-write leaves the previous file
  // intact rather than a truncated one.
  const tmp = `${FILE}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2), "utf8");
  await rename(tmp, FILE);
}

/** Runs `fn` against the state and persists it, unless `fn` throws. */
async function mutate<T>(fn: (state: State) => T): Promise<T> {
  const run = queue.then(async () => {
    const state = await load();
    const result = fn(state);
    await persist(state);
    return result;
  });
  // Keep the chain alive even if this link rejects, or one failed write
  // would wedge every later mutation behind it.
  queue = run.catch(() => undefined);
  return run;
}

export async function listPresets(): Promise<StoredPreset[]> {
  return (await load()).presets;
}

export async function createPreset(name: string, hiddenPaths: string[]): Promise<StoredPreset> {
  return mutate((s) => {
    const preset: StoredPreset = {
      id: makeId(),
      name,
      hiddenPaths,
      createdAt: new Date().toISOString(),
    };
    s.presets.push(preset);
    return preset;
  });
}

export async function updatePreset(
  id: string,
  patch: Partial<Pick<StoredPreset, "name" | "hiddenPaths">>,
): Promise<StoredPreset | null> {
  return mutate((s) => {
    const preset = s.presets.find((p) => p.id === id);
    if (!preset) return null;
    if (patch.name !== undefined) preset.name = patch.name;
    if (patch.hiddenPaths !== undefined) preset.hiddenPaths = patch.hiddenPaths;
    return preset;
  });
}

export async function deletePreset(id: string): Promise<boolean> {
  return mutate((s) => {
    if (s.presets.length <= 1) throw new Error("last_preset");
    const before = s.presets.length;
    s.presets = s.presets.filter((p) => p.id !== id);
    return s.presets.length < before;
  });
}
