/** CNN's five-zone labels, matching edition.cnn.com/markets/fear-and-greed. */
export function ratingFromScore(score: number): string {
  if (score <= 24) return "extreme fear";
  if (score <= 44) return "fear";
  if (score <= 55) return "neutral";
  if (score <= 75) return "greed";
  return "extreme greed";
}

const CNN_RATINGS = new Set([
  "extreme fear",
  "fear",
  "neutral",
  "greed",
  "extreme greed",
]);

/** Canonical CNN label for a score, preferring the feed's own rating. */
export function ratingOf(score: number, rating?: string): string {
  const cleaned = (rating ?? "").trim().toLowerCase().replace(/_/g, " ");
  if (CNN_RATINGS.has(cleaned)) return cleaned;
  return ratingFromScore(score);
}

export function zoneOf(
  score: number,
  rating?: string
): { label: string; color: string } {
  const r = ratingOf(score, rating);
  const label = r.toUpperCase();
  if (r.includes("fear")) return { label, color: "text-down" };
  if (r.includes("greed")) return { label, color: "text-up" };
  return { label, color: "text-text-primary" };
}

/** CNN 0–100 track position. */
export function markerPercent(score: number): number {
  return Math.min(100, Math.max(0, score));
}
