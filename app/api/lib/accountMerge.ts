type Identified = { id: string };

export type MergeableAccount = {
  id: string;
  createdAt: string;
  lastLoginAt: string | null;
  lastSeenAt: string | null;
  presets: Identified[];
  alerts: Identified[];
  triggers: Identified[];
  backtestRuns: Identified[];
};

export type UserState<T extends MergeableAccount = MergeableAccount> = {
  users: T[];
};

function laterIso(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
}

function earlierIso(a: string, b: string): string {
  return a <= b ? a : b;
}

/**
 * Overlay `local` (the mutation) onto `latest` (fresh disk).
 * IDs only on disk are kept, so an empty snapshot cannot wipe accounts.
 * Matching IDs take local collections (so deletes stick) and the later timestamps.
 */
export function mergeUserState<T extends MergeableAccount>(
  latest: UserState<T>,
  local: UserState<T>
): UserState<T> {
  const map = new Map<string, T>();
  for (const user of Array.isArray(latest.users) ? latest.users : []) {
    if (user?.id) map.set(user.id, user);
  }
  for (const user of Array.isArray(local.users) ? local.users : []) {
    if (!user?.id) continue;
    const prev = map.get(user.id);
    map.set(
      user.id,
      prev
        ? {
            ...user,
            createdAt: earlierIso(prev.createdAt, user.createdAt),
            lastLoginAt: laterIso(prev.lastLoginAt, user.lastLoginAt),
            lastSeenAt: laterIso(prev.lastSeenAt, user.lastSeenAt),
          }
        : user
    );
  }
  return { users: [...map.values()] };
}
