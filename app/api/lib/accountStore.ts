/**
 * Invite-only accounts: the admin mints a UUID, the tester signs in with it.
 * Each account owns its own preset list so layouts don't leak across testers.
 */
import { randomUUID } from "node:crypto";
import { durableStore } from "./durableStore";
import { blankPreset, makePresetId, type StoredPreset } from "./presetStore";

export const ONLINE_MS = 2 * 60_000;

export type UserAccount = {
  id: string;
  createdAt: string;
  lastLoginAt: string | null;
  lastSeenAt: string | null;
  presets: StoredPreset[];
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

const store = durableStore<State>("users.json", () => ({ users: [] }));

export function isUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

export function connectionOk(user: Pick<UserAccount, "lastSeenAt">, now = Date.now()): boolean {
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

export async function createUser(): Promise<UserAccount> {
  return store.mutate((s) => {
    const now = new Date().toISOString();
    const user: UserAccount = {
      id: randomUUID(),
      createdAt: now,
      lastLoginAt: null,
      lastSeenAt: null,
      presets: [blankPreset()],
    };
    s.users.push(user);
    return user;
  });
}

export async function listUserRows(): Promise<UserRow[]> {
  const state = await store.load();
  const now = Date.now();
  return [...state.users]
    .filter((u) => isUuid(u.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((u) => toRow(u, now));
}

export async function getUser(id: string): Promise<UserAccount | undefined> {
  const state = await store.load();
  return state.users.find((u) => u.id === id);
}

export async function loginUser(id: string): Promise<UserAccount | null> {
  const trimmed = id.trim();
  if (!isUuid(trimmed)) return null;
  return store.mutate((s) => {
    const user = s.users.find((u) => u.id === trimmed);
    if (!user) return null;
    const now = new Date().toISOString();
    user.lastLoginAt = now;
    user.lastSeenAt = now;
    if (user.presets.length === 0) user.presets.push(blankPreset());
    return user;
  });
}

export async function heartbeatUser(id: string): Promise<boolean> {
  return store.mutate((s) => {
    const user = s.users.find((u) => u.id === id);
    if (!user) return false;
    user.lastSeenAt = new Date().toISOString();
    return true;
  });
}

export async function mutateUserPresets<R>(
  userId: string,
  fn: (presets: StoredPreset[]) => R,
): Promise<R | null> {
  return store.mutate((s) => {
    const user = s.users.find((u) => u.id === userId);
    if (!user) return null;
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
  hiddenPaths: string[],
): Promise<StoredPreset | null> {
  return mutateUserPresets(userId, (presets) => {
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
  patch: Partial<Pick<StoredPreset, "name" | "hiddenPaths">>,
): Promise<StoredPreset | null> {
  return mutateUserPresets(userId, (presets) => {
    const preset = presets.find((p) => p.id === id);
    if (!preset) return null;
    if (patch.name !== undefined) preset.name = patch.name;
    if (patch.hiddenPaths !== undefined) preset.hiddenPaths = patch.hiddenPaths;
    return preset;
  });
}

export async function deleteUserPreset(userId: string, id: string): Promise<boolean> {
  return (
    (await mutateUserPresets(userId, (presets) => {
      if (presets.length <= 1) throw new Error("last_preset");
      const before = presets.length;
      const next = presets.filter((p) => p.id !== id);
      if (next.length === before) return false;
      presets.splice(0, presets.length, ...next);
      return true;
    })) ?? false
  );
}
