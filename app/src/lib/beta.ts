/**
 * Vercel / production builds show the beta landing once, then the terminal.
 * Local `npm run dev` skips the landing unless VITE_BETA_TEST=1.
 * Vercel builds inject VITE_BETA_TEST=1 in scripts/vercel-build.mjs.
 *
 * The landing does not collect a UUID. Laravel admin still mints tester keys
 * for local PHP hosts.
 */
export const isBetaTest =
  import.meta.env.VITE_BETA_TEST === "1" || import.meta.env.PROD;

export const BETA_SESSION_KEY = "velaris:beta-session";
export const TERMINAL_ENTERED_KEY = "velaris:terminal-entered";
const PREVIOUS_SESSION_KEYS = ["fcknovex:beta-session"] as const;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function hasEnteredTerminal(): boolean {
  try {
    return window.localStorage.getItem(TERMINAL_ENTERED_KEY) === "1";
  } catch {
    return false;
  }
}

export function enterTerminal(): void {
  window.localStorage.setItem(TERMINAL_ENTERED_KEY, "1");
}

/** Optional tester UUID from a previous invite login — never the landing flag. */
export function readBetaSession(): string | null {
  try {
    const current = window.localStorage.getItem(BETA_SESSION_KEY);
    if (current && UUID_RE.test(current)) return current;
    for (const previous of PREVIOUS_SESSION_KEYS) {
      const value = window.localStorage.getItem(previous);
      if (!value || !UUID_RE.test(value)) continue;
      window.localStorage.setItem(BETA_SESSION_KEY, value);
      window.localStorage.removeItem(previous);
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeBetaSession(id: string): void {
  const value = id.trim();
  if (!UUID_RE.test(value)) return;
  window.localStorage.setItem(BETA_SESSION_KEY, value);
  for (const previous of PREVIOUS_SESSION_KEYS) {
    window.localStorage.removeItem(previous);
  }
}
