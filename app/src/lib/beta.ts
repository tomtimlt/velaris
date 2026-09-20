/**
 * Hosted / production builds always require a UUID session.
 * Local `npm run dev` stays open unless VITE_BETA_TEST=1.
 * Vercel builds also inject VITE_BETA_TEST=1 in scripts/vercel-build.mjs.
 */
export const isBetaTest =
  import.meta.env.VITE_BETA_TEST === "1" || import.meta.env.PROD;

export const BETA_SESSION_KEY = "velaris:beta-session";
const LEGACY_BETA_SESSION_KEY = "fcknovex:beta-session";

export function readBetaSession(): string | null {
  try {
    const current = window.localStorage.getItem(BETA_SESSION_KEY);
    if (current) return current;
    const legacy = window.localStorage.getItem(LEGACY_BETA_SESSION_KEY);
    if (legacy) {
      window.localStorage.setItem(BETA_SESSION_KEY, legacy);
      window.localStorage.removeItem(LEGACY_BETA_SESSION_KEY);
      return legacy;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeBetaSession(email: string): void {
  window.localStorage.setItem(BETA_SESSION_KEY, email.trim());
  window.localStorage.removeItem(LEGACY_BETA_SESSION_KEY);
}
