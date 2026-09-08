/**
 * Canonical scalar stats for new analytics. Correlation.ts keeps its own
 * pearson; this module is the one later phases import.
 */

export type DatedSeries = { dates: string[]; closes: number[] };

export function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

export function variance(xs: number[], ddof = 1): number {
  if (xs.length <= ddof) return 0;
  const m = mean(xs);
  let a = 0;
  for (const x of xs) a += (x - m) * (x - m);
  return a / (xs.length - ddof);
}

export function stdev(xs: number[], ddof = 1): number {
  return Math.sqrt(variance(xs, ddof));
}

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function mad(xs: number[]): number {
  if (xs.length === 0) return 0;
  const m = mean(xs);
  let s = 0;
  for (const x of xs) s += Math.abs(x - m);
  return s / xs.length;
}

/** Bias-corrected sample skewness. */
export function skewness(xs: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  const m = mean(xs);
  const s = stdev(xs);
  if (s === 0) return 0;
  let a = 0;
  for (const x of xs) {
    const z = (x - m) / s;
    a += z * z * z;
  }
  return (n / ((n - 1) * (n - 2))) * a;
}

/** Excess kurtosis (Fisher); normal = 0. */
export function kurtosis(xs: number[]): number {
  const n = xs.length;
  if (n < 4) return 0;
  const m = mean(xs);
  const s = stdev(xs);
  if (s === 0) return 0;
  let a = 0;
  for (const x of xs) {
    const z = (x - m) / s;
    a += z * z * z * z;
  }
  const adj =
    ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * a -
    (3 * (n - 1) * (n - 1)) / ((n - 2) * (n - 3));
  return adj;
}

export function pearson(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i];
    sy += ys[i];
  }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const den = Math.sqrt(dx * dy);
  return den === 0 ? 0 : num / den;
}

/** Simple arithmetic returns; length is n−1. */
export function simpleReturns(closes: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const prev = closes[i - 1];
    out.push(prev === 0 ? 0 : closes[i] / prev - 1);
  }
  return out;
}

/** Inner join on ISO dates; dates sort lexicographically = chronologically. */
export function alignByDate(series: DatedSeries[]): { dates: string[]; closes: number[][] } {
  if (series.length === 0) return { dates: [], closes: [] };
  const maps = series.map((s) => {
    const m = new Map<string, number>();
    for (let i = 0; i < s.dates.length; i++) m.set(s.dates[i], s.closes[i]);
    return m;
  });
  let keys = new Set(maps[0].keys());
  for (let i = 1; i < maps.length; i++) {
    const next = new Set<string>();
    for (const k of keys) if (maps[i].has(k)) next.add(k);
    keys = next;
  }
  const dates = [...keys].sort();
  return { dates, closes: maps.map((m) => dates.map((d) => m.get(d) as number)) };
}

export function histogram(xs: number[], bins = 17): { label: string; value: number }[] {
  if (xs.length === 0 || bins < 2) return [];
  let lo = xs[0];
  let hi = xs[0];
  for (const x of xs) {
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  if (lo === hi) return [{ label: lo.toFixed(2), value: xs.length }];
  const w = (hi - lo) / bins;
  const counts = new Array<number>(bins).fill(0);
  for (const x of xs) {
    let i = Math.floor((x - lo) / w);
    if (i >= bins) i = bins - 1;
    if (i < 0) i = 0;
    counts[i] += 1;
  }
  return counts.map((value, i) => ({
    label: (lo + (i + 0.5) * w).toFixed(3),
    value,
  }));
}
