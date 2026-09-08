/**
 * Persistence for alerts and their trigger history.
 *
 * A JSON file: a single-user terminal doesn't need a database provisioned
 * before it can remember a price level. Every read and write goes through
 * this module, so swapping in a real database later is a change to one file.
 */
import { jsonStore } from "./jsonStore";
import type { Alert, Trigger } from "./alerts";

/** Trigger history is a log, so it needs a ceiling like the HTTP cache has. */
const MAX_TRIGGERS = 300;

type State = { alerts: Alert[]; triggers: Trigger[] };

const store = jsonStore<State>("alerts.json", () => ({ alerts: [], triggers: [] }));

/** Runs `fn` against the state and persists it, pruning trigger history first. */
function mutate<T>(fn: (state: State) => T | Promise<T>): Promise<T> {
  return store.mutate(async (s) => {
    const result = await fn(s);
    s.triggers = s.triggers.slice(-MAX_TRIGGERS);
    return result;
  });
}

export async function listAlerts(): Promise<Alert[]> {
  return (await store.load()).alerts;
}

export async function listTriggers(): Promise<Trigger[]> {
  // Newest first: the page shows the most recent fires at the top.
  return [...(await store.load()).triggers].reverse();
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
