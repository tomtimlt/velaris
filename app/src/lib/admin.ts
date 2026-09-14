export const ADMIN_KEY_STORAGE = 'fcknovex:admin-key'

export function readAdminKey(): string | null {
  try {
    return window.localStorage.getItem(ADMIN_KEY_STORAGE)
  } catch {
    return null
  }
}

export function writeAdminKey(key: string): void {
  window.localStorage.setItem(ADMIN_KEY_STORAGE, key.trim())
}

export function clearAdminKey(): void {
  window.localStorage.removeItem(ADMIN_KEY_STORAGE)
}