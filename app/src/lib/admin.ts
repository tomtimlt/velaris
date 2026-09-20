export const ADMIN_KEY_STORAGE = "velaris:admin-key";
const LEGACY_ADMIN_KEY_STORAGE = "fcknovex:admin-key";

function migrateAdminKey(): string | null {
  const current = window.localStorage.getItem(ADMIN_KEY_STORAGE);
  if (current) return current;
  const legacy = window.localStorage.getItem(LEGACY_ADMIN_KEY_STORAGE);
  if (legacy) {
    window.localStorage.setItem(ADMIN_KEY_STORAGE, legacy);
    window.localStorage.removeItem(LEGACY_ADMIN_KEY_STORAGE);
    return legacy;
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
  window.localStorage.removeItem(LEGACY_ADMIN_KEY_STORAGE);
}

export function clearAdminKey(): void {
  window.localStorage.removeItem(ADMIN_KEY_STORAGE);
  window.localStorage.removeItem(LEGACY_ADMIN_KEY_STORAGE);
}
