/**
 * Persistence for alerts and their trigger history.
 *
 * A JSON file rather than the MySQL scaffolding in db/: nothing in this app
 * has ever wired a database (no DATABASE_URL, no caller of getDb), and a
 * single-user terminal should not need one provisioned before it can
 * remember a price level. Every read and write goes through this module, so
 * swapping in Drizzle later is a change to one file.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Alert, Trigger } from "./alerts";

const FILE = join(process.cwd(), ".data", "alerts.json");

/** Trigger history is a log, so it needs a ceiling like the HTTP cache has. */
const MAX_TRIGGERS = 300;

type State = { alerts: Alert[]; triggers: Trigger[] };

let cache: State | null = null;
/** Serialises writes: two mutations in the same tick must not interleave. */
let queue: Promise<unknown> = Promise.resolve();

async function load(): Promise<State> {
  if (cache) return cache;
  try {
    const raw = await readFile(FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<State>;
    cache = {
      alerts: parsed.alerts ?? [],
      triggers: parsed.triggers ?? [],
    };
  } catch {
    // Missing or unreadable file is the empty state, not an error: a fresh
    // install has no alerts yet.
    cache = { alerts: [], triggers: [] };
  }
  return cache;
}

async function persist(state: State): Promise<void> {
  await mkdir(dirname(FILE), { recursive: true });
  // Written aside then renamed: a crash mid-write leaves the previous file
  // intact rather than a truncated one that would read as "no alerts".
  const tmp = `${FILE}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2), "utf8");
  await rename(tmp, FILE);
}

/** Runs `fn` against the state and persists whatever it returns. */
async function mutate<T>(fn: (state: State) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const state = await load();
    const result = await fn(state);
    state.triggers = state.triggers.slice(-MAX_TRIGGERS);
    await persist(state);
    return result;
  });
  // Keep the chain alive even if this link rejects, or one failed write would
  // wedge every later mutation behind it.
  queue = run.catch(() => undefined);
  return run;
}

export async function listAlerts(): Promise<Alert[]> {
  return (await load()).alerts;
}

export async function listTriggers(): Promise<Trigger[]> {
  // Newest first: the page shows the most recent fires at the top.
  return [...(await load()).triggers].reverse();
}

export async function addAlert(alert: Alert): Promise<Alert> {
  return mutate((s) => {
    s.alerts.push(alert);
    return alert;
  });
}

export async function patchAlert(
  id: string,
  patch: Partial<Alert>,
): Promise<Alert | null> {
  return mutate((s) => {
    const found = s.alerts.find((a) => a.id === id);
    if (!found) return null;
    Object.assign(found, patch);
    return found;
  });
}

export async function removeAlert(id: string): Promise<boolean> {
  return mutate((s) => {
    const before = s.alerts.length;
    s.alerts = s.alerts.filter((a) => a.id !== id);
    // Its history goes with it, so a deleted alert leaves no orphan rows.
    s.triggers = s.triggers.filter((t) => t.alertId !== id);
    return s.alerts.length < before;
  });
}

export async function addTrigger(trigger: Trigger): Promise<void> {
  await mutate((s) => {
    s.triggers.push(trigger);
  });
}

export async function markTriggersRead(ids?: string[]): Promise<void> {
  await mutate((s) => {
    for (const t of s.triggers) {
      if (!ids || ids.includes(t.id)) t.read = true;
    }
  });
}

/** Applies the poller's verdicts in one write rather than one per alert. */
export async function commitPoll(
  updates: { id: string; patch: Partial<Alert> }[],
  triggers: Trigger[],
): Promise<void> {
  if (updates.length === 0 && triggers.length === 0) return;
  await mutate((s) => {
    for (const { id, patch } of updates) {
      const found = s.alerts.find((a) => a.id === id);
      if (found) Object.assign(found, patch);
    }
    s.triggers.push(...triggers);
  });
}
