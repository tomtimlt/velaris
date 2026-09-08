import { pearson, stdev } from "./basic";

export function rollingCorr(xs: number[], ys: number[], window: number): (number | null)[] {
  const n = Math.min(xs.length, ys.length);
  const w = Math.max(3, window);
  const out: (number | null)[] = new Array(n).fill(null);
  for (let i = w - 1; i < n; i++) {
    out[i] = pearson(xs.slice(i - w + 1, i + 1), ys.slice(i - w + 1, i + 1));
  }
  return out;
}

export function rollingStdev(xs: number[], window: number): (number | null)[] {
  const w = Math.max(2, window);
  const out: (number | null)[] = new Array(xs.length).fill(null);
  for (let i = w - 1; i < xs.length; i++) {
    out[i] = stdev(xs.slice(i - w + 1, i + 1));
  }
  return out;
}

export function rollingMean(xs: number[], window: number): (number | null)[] {
  const w = Math.max(1, window);
  const out: (number | null)[] = new Array(xs.length).fill(null);
  let s = 0;
  for (let i = 0; i < xs.length; i++) {
    s += xs[i];
    if (i >= w) s -= xs[i - w];
    if (i >= w - 1) out[i] = s / w;
  }
  return out;
}
