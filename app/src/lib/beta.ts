/**
 * Hosted / production builds always require a UUID session.
 * Local `npm run dev` stays open unless VITE_BETA_TEST=1.
 * Vercel builds also inject VITE_BETA_TEST=1 in scripts/vercel-build.mjs.
 */
export const isBetaTest =
  import.meta.env.VITE_BETA_TEST === "1" || import.meta.env.PROD;

export const BETA_SESSION_KEY = "fcknovex:beta-session";

export function readBetaSession(): string | null {
  try {
    return window.localStorage.getItem(BETA_SESSION_KEY);
  } catch {
    return null;
  }
}

export function writeBetaSession(email: string): void {
  window.localStorage.setItem(BETA_SESSION_KEY, email.trim());
}
