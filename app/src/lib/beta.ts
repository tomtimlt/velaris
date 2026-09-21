/**
 * Hosted / production builds always require a UUID session.
 * Local `npm run dev` stays open unless VITE_BETA_TEST=1.
 * Vercel builds also inject VITE_BETA_TEST=1 in scripts/vercel-build.mjs.
 */
export const isBetaTest =
  import.meta.env.VITE_BETA_TEST === "1" || import.meta.env.PROD;

export const BETA_SESSION_KEY = "velaris:beta-session";
const PREVIOUS_SESSION_KEYS = ["fcknovex:beta-session"] as const;

export function readBetaSession(): string | null {
  try {
    const current = window.localStorage.getItem(BETA_SESSION_KEY);
    if (current) return current;
    for (const previous of PREVIOUS_SESSION_KEYS) {
      const value = window.localStorage.getItem(previous);
      if (!value) continue;
      window.localStorage.setItem(BETA_SESSION_KEY, value);
      window.localStorage.removeItem(previous);
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeBetaSession(email: string): void {
  window.localStorage.setItem(BETA_SESSION_KEY, email.trim());
  for (const previous of PREVIOUS_SESSION_KEYS) {
    window.localStorage.removeItem(previous);
  }
}
