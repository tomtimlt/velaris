/**
 * Invite-only accounts: the admin mints a UUID, the tester signs in with it.
 * Each account owns its own preset list so layouts don't leak across testers.
 */
import { randomUUID } from "node:crypto";
import { durableStore } from "./durableStore";
import { mergeUserState } from "./accountMerge";
import { blankPreset, makePresetId, type StoredPreset } from "./presetStore";
import type { Alert, Trigger } from "./alerts";
import type { SavedRun } from "./backtest/types";

export const ONLINE_MS = 2 * 60_000;
/** Mirrors alertStore's own cap — a log needs a ceiling wherever it lives. */
const MAX_TRIGGERS = 300;
/** Mirrors backtestStore's own cap. */
const MAX_RUNS = 100;

export type UserAccount = {
  id: string;
  createdAt: string;
  lastLoginAt: string | null;
  lastSeenAt: string | null;
  presets: StoredPreset[];
  alerts: Alert[];
  triggers: Trigger[];
  backtestRuns: SavedRun[];
};

export type UserRow = {
  id: string;
  createdAt: string;
  lastLoginAt: string | null;
  lastSeenAt: string | null;
  connected: boolean;
};

type State = { users: UserAccount[] };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const store = durableStore<State>("users.json", () => ({ users: [] }), {
  merge: mergeUserState,
});

export function isUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export function connectionOk(
  user: Pick<UserAccount, "lastSeenAt">,
  now = Date.now()
): boolean {
  if (!user.lastSeenAt) return false;
  const at = Date.parse(user.lastSeenAt);
  return Number.isFinite(at) && now - at < ONLINE_MS;
}

function toRow(user: UserAccount, now = Date.now()): UserRow {
  return {
    id: user.id,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    lastSeenAt: user.lastSeenAt,
    connected: connectionOk(user, now),
  };
}

function usersOf(s: State): UserAccount[] {
  if (!Array.isArray(s.users)) s.users = [];
  return s.users;
}

/**
 * Backfills collections onto a record written before they existed.
 * Called on every mutation path so an older account self-heals in place,
 * the same way `presets.length === 0` is patched up below.
 */
function ensureCollections(user: UserAccount): UserAccount {
  if (!Array.isArray(user.alerts)) user.alerts = [];
  if (!Array.isArray(user.triggers)) user.triggers = [];
  if (!Array.isArray(user.backtestRuns)) user.backtestRuns = [];
  return user;
}

export async function createUser(): Promise<UserAccount> {
  return store.mutate(s => {
    const now = new Date().toISOString();
    const user: UserAccount = {
      id: randomUUID(),
      createdAt: now,
      lastLoginAt: null,
      lastSeenAt: null,
      presets: [blankPreset()],
      alerts: [],
      triggers: [],
      backtestRuns: [],
    };
    usersOf(s).push(user);
    return user;
  });
}

/**
 * The mutation primitive every per-account collection (presets, alerts,
 * triggers, backtest runs) is built on: find the account, backfill any
 * collection missing from an older record, run `fn`, persist.
 */
async function mutateUser<R>(
  userId: string,
  fn: (user: UserAccount) => R
): Promise<R | null> {
  return store.mutate(s => {
    const user = usersOf(s).find(u => u.id === userId);
    if (!user) return null;
    ensureCollections(user);
    return fn(user);
  });
}

export async function listUserRows(): Promise<UserRow[]> {
  const state = await store.load();
  const now = Date.now();
  return [...usersOf(state)]
    .filter(u => isUuid(u.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(u => toRow(u, now));
}

export async function getUser(id: string): Promise<UserAccount | undefined> {
  const state = await store.load();
  return usersOf(state).find(u => u.id === id);
}

export async function loginUser(id: string): Promise<UserAccount | null> {
  const trimmed = id.trim();
  if (!isUuid(trimmed)) return null;
  return store.mutate(s => {
    const user = usersOf(s).find(u => u.id === trimmed);
    if (!user) return null;
    const now = new Date().toISOString();
    user.lastLoginAt = now;
    user.lastSeenAt = now;
    if (user.presets.length === 0) user.presets.push(blankPreset());
    ensureCollections(user);
    return user;
  });
}

export async function heartbeatUser(id: string): Promise<boolean> {
  return store.mutate(s => {
    const user = usersOf(s).find(u => u.id === id);
    if (!user) return false;
    user.lastSeenAt = new Date().toISOString();
    return true;
  });
}

export async function mutateUserPresets<R>(
  userId: string,
  fn: (presets: StoredPreset[]) => R
): Promise<R | null> {
  return mutateUser(userId, user => {
    if (user.presets.length === 0) user.presets.push(blankPreset());
    return fn(user.presets);
  });
}

export async function listUserPresets(userId: string): Promise<StoredPreset[]> {
  const user = await getUser(userId);
  if (!user) return [];
  return user.presets.length > 0 ? user.presets : [blankPreset()];
}

export async function createUserPreset(
  userId: string,
  name: string,
  hiddenPaths: string[]
): Promise<StoredPreset | null> {
  return mutateUserPresets(userId, presets => {
    const preset: StoredPreset = {
      id: makePresetId(),
      name,
      hiddenPaths,
      createdAt: new Date().toISOString(),
    };
    presets.push(preset);
    return preset;
  });
}

export async function updateUserPreset(
  userId: string,
  id: string,
  patch: Partial<Pick<StoredPreset, "name" | "hiddenPaths">>
): Promise<StoredPreset | null> {
  return mutateUserPresets(userId, presets => {
    const preset = presets.find(p => p.id === id);
    if (!preset) return null;
    if (patch.name !== undefined) preset.name = patch.name;
    if (patch.hiddenPaths !== undefined) preset.hiddenPaths = patch.hiddenPaths;
    return preset;
  });
}

export async function deleteUserPreset(
  userId: string,
  id: string
): Promise<boolean> {
  return (
    (await mutateUserPresets(userId, presets => {
      if (presets.length <= 1) throw new Error("last_preset");
      const before = presets.length;
      const next = presets.filter(p => p.id !== id);
      if (next.length === before) return false;
      presets.splice(0, presets.length, ...next);
      return true;
    })) ?? false
  );
}

// ---------------------------------------------------------------------------
// Alerts — same per-account isolation as presets, so one tester's price
// levels never show up on another's terminal.
// ---------------------------------------------------------------------------

export async function listUserAlerts(userId: string): Promise<Alert[]> {
  const user = await getUser(userId);
  return user && Array.isArray(user.alerts) ? user.alerts : [];
}

export async function listUserTriggers(userId: string): Promise<Trigger[]> {
  const user = await getUser(userId);
  return user && Array.isArray(user.triggers) ? user.triggers : [];
}

export async function addUserAlert(
  userId: string,
  alert: Alert
): Promise<Alert | null> {
  return mutateUser(userId, user => {
    user.alerts.push(alert);
    return alert;
  });
}

export async function patchUserAlert(
  userId: string,
  id: string,
  patch: Partial<Alert>
): Promise<Alert | null> {
  return mutateUser(userId, user => {
    const found = user.alerts.find(a => a.id === id);
    if (!found) return null;
    Object.assign(found, patch);
    return found;
  });
}

export async function removeUserAlert(
  userId: string,
  id: string
): Promise<boolean> {
  return (
    (await mutateUser(userId, user => {
      const before = user.alerts.length;
      user.alerts = user.alerts.filter(a => a.id !== id);
      // Its history goes with it, matching alertStore's shared-store behaviour.
      user.triggers = user.triggers.filter(t => t.alertId !== id);
      return user.alerts.length < before;
    })) ?? false
  );
}

export async function markUserTriggersRead(
  userId: string,
  ids?: string[]
): Promise<void> {
  await mutateUser(userId, user => {
    for (const t of user.triggers) {
      if (!ids || ids.includes(t.id)) t.read = true;
    }
  });
}

/** Applies one account's poll verdicts in a single write. */
export async function commitUserPoll(
  userId: string,
  updates: { id: string; patch: Partial<Alert> }[],
  triggers: Trigger[]
): Promise<void> {
  if (updates.length === 0 && triggers.length === 0) return;
  await mutateUser(userId, user => {
    for (const { id, patch } of updates) {
      const found = user.alerts.find(a => a.id === id);
      if (found) Object.assign(found, patch);
    }
    user.triggers.push(...triggers);
    user.triggers = user.triggers.slice(-MAX_TRIGGERS);
  });
}

/**
 * Every account's own alerts, for the background poller only — never
 * exposed over the API, which is why it skips the UUID/admin-table filter
 * `listUserRows` applies.
 */
export async function listAllUserAlerts(): Promise<
  { userId: string; alerts: Alert[] }[]
> {
  const state = await store.load();
  return usersOf(state)
    .filter(u => Array.isArray(u.alerts) && u.alerts.length > 0)
    .map(u => ({ userId: u.id, alerts: u.alerts }));
}

// ---------------------------------------------------------------------------
// Saved backtest runs — same per-account isolation.
// ---------------------------------------------------------------------------

export async function listUserBacktestRuns(
  userId: string
): Promise<SavedRun[]> {
  const user = await getUser(userId);
  const runs =
    user && Array.isArray(user.backtestRuns) ? user.backtestRuns : [];
  return [...runs].reverse();
}

export async function addUserBacktestRun(
  userId: string,
  run: SavedRun
): Promise<SavedRun | null> {
  return mutateUser(userId, user => {
    user.backtestRuns.push(run);
    user.backtestRuns = user.backtestRuns.slice(-MAX_RUNS);
    return run;
  });
}

export async function removeUserBacktestRun(
  userId: string,
  id: string
): Promise<boolean> {
  return (
    (await mutateUser(userId, user => {
      const before = user.backtestRuns.length;
      user.backtestRuns = user.backtestRuns.filter(r => r.id !== id);
      return user.backtestRuns.length < before;
    })) ?? false
  );
}
