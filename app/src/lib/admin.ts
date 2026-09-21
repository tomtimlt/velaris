export const ADMIN_KEY_STORAGE = "velaris:admin-key";
const PREVIOUS_ADMIN_KEYS = ["fcknovex:admin-key"] as const;

function migrateAdminKey(): string | null {
  const current = window.localStorage.getItem(ADMIN_KEY_STORAGE);
  if (current) return current;
  for (const previous of PREVIOUS_ADMIN_KEYS) {
    const value = window.localStorage.getItem(previous);
    if (!value) continue;
    window.localStorage.setItem(ADMIN_KEY_STORAGE, value);
    window.localStorage.removeItem(previous);
    return value;
  }
  return null;
}

export function readAdminKey(): string | null {
  try {
    return migrateAdminKey();
  } catch {
    return null;
  }
}

export function writeAdminKey(key: string): void {
  window.localStorage.setItem(ADMIN_KEY_STORAGE, key.trim());
  for (const previous of PREVIOUS_ADMIN_KEYS) {
    window.localStorage.removeItem(previous);
  }
}

export function clearAdminKey(): void {
  window.localStorage.removeItem(ADMIN_KEY_STORAGE);
  for (const previous of PREVIOUS_ADMIN_KEYS) {
    window.localStorage.removeItem(previous);
  }
}
