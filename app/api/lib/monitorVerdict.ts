/**
 * Seven-rung country verdict used by the Econ Overview fiche.
 *
 * A line is scored on its own scale, then the six scores are read together:
 * one weak line pulls the header down even if the rest look fine. Annual
 * prints keep their colour; the header takes a dotted outline so the reader
 * can see the verdict is standing on yearly data.
 */
export type Verdict =
  | "solid"
  | "healthy"
  | "stable"
  | "mixed"
  | "strained"
  | "fragile"
  | "critical"
  | "insufficient";

export type LineTone = "up" | "mid-up" | "neutral" | "mid-down" | "down" | "none";

export const VERDICT_LABEL: Record<Verdict, string> = {
  solid: "Solide",
  healthy: "Sain",
  stable: "Stable",
  mixed: "Mitigé",
  strained: "Tendu",
  fragile: "Fragile",
  critical: "Critique",
  insufficient: "Données insuffisantes",
};

/** Map a 0–6 line score onto a liseré. 3 is the quiet middle. */
export function toneOf(score: number | null): LineTone {
  if (score == null) return "none";
  if (score >= 5.5) return "up";
  if (score >= 4.5) return "mid-up";
  if (score >= 3.5) return "neutral";
  if (score >= 2.5) return "neutral";
  if (score >= 1.5) return "mid-down";
  return "down";
}

export function scoreGdp(v: number): number {
  if (v >= 4) return 6;
  if (v >= 2) return 5;
  if (v >= 0.5) return 4;
  if (v >= -0.5) return 3;
  if (v >= -2) return 2;
  if (v >= -4) return 1;
  return 0;
}

export function scoreInflation(v: number): number {
  // 1.5–3 is the comfortable band for most inflation-targeters.
  if (v >= 1.5 && v <= 3) return 5;
  if (v >= 0.5 && v < 1.5) return 4;
  if (v > 3 && v <= 4) return 4;
  if (v > 4 && v <= 6) return 2;
  if (v > 6 && v <= 10) return 1;
  if (v > 10) return 0;
  if (v >= 0) return 3;
  return 2; // deflation
}

export function scoreUnemployment(v: number): number {
  if (v < 4) return 6;
  if (v < 6) return 5;
  if (v < 8) return 4;
  if (v < 10) return 3;
  if (v < 13) return 2;
  if (v < 18) return 1;
  return 0;
}

export function scoreDebt(v: number): number {
  if (v < 40) return 6;
  if (v < 60) return 5;
  if (v < 80) return 4;
  if (v < 100) return 3;
  if (v < 130) return 2;
  if (v < 170) return 1;
  return 0;
}

export function scoreCurrentAccount(v: number): number {
  if (v >= 4) return 6;
  if (v >= 1) return 5;
  if (v >= -1) return 4;
  if (v >= -3) return 3;
  if (v >= -6) return 2;
  if (v >= -10) return 1;
  return 0;
}

export function verdictOf(scores: number[], annualShare: number): { verdict: Verdict; dotted: boolean } {
  if (scores.length < 3) return { verdict: "insufficient", dotted: annualShare >= 0.5 };
  const mean = scores.reduce((s, n) => s + n, 0) / scores.length;
  const dotted = annualShare >= 0.5;
  let verdict: Verdict;
  if (mean >= 5.2) verdict = "solid";
  else if (mean >= 4.4) verdict = "healthy";
  else if (mean >= 3.6) verdict = "stable";
  else if (mean >= 2.8) verdict = "mixed";
  else if (mean >= 2.0) verdict = "strained";
  else if (mean >= 1.2) verdict = "fragile";
  else verdict = "critical";
  return { verdict, dotted };
}
