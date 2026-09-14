/** Vercel test builds set this so local `npm run dev` keeps AI Bias. */
export const isBetaTest = import.meta.env.VITE_BETA_TEST === '1'

export const BETA_SESSION_KEY = 'fcknovex:beta-session'

export function readBetaSession(): string | null {
  try {
    return window.localStorage.getItem(BETA_SESSION_KEY)
  } catch {
    return null
  }
}

export function writeBetaSession(email: string): void {
  window.localStorage.setItem(BETA_SESSION_KEY, email.trim())
}
