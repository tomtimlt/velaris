/**
 * Long-only allocators. `maxSharpe` is a clipped tangency portfolio
 * (Σ^{-1} μ, negatives zeroed, renormalised) — not a constrained QP.
 */
import { invertMatrix } from "../microstructure";

function ridgeInvert(cov: number[][]): number[][] | null {
  const ridged = cov.map((row, i) => row.map((v, j) => (i === j ? v + 1e-10 : v)));
  return invertMatrix(ridged);
}

function clipRenorm(w: number[]): number[] {
  const clipped = w.map((v) => (v > 0 ? v : 1e-9));
  const s = clipped.reduce((a, b) => a + b, 0);
  if (s <= 0) return w.map(() => 1 / w.length);
  return clipped.map((v) => v / s);
}

function mul(cov: number[][], w: number[]): number[] {
  return cov.map((row) => row.reduce((s, v, j) => s + v * w[j], 0));
}

export function minVariance(cov: number[][]): number[] {
  const n = cov.length;
  if (n === 0) return [];
  const inv = ridgeInvert(cov);
  if (!inv) {
    const iv = cov.map((row, i) => (row[i] > 0 ? 1 / row[i] : 0));
    return clipRenorm(iv);
  }
  const ones = new Array<number>(n).fill(1);
  const w = mul(inv, ones);
  return clipRenorm(w);
}

/**
 * Clipped tangency: w ∝ Σ^{-1} μ. Not a long-only quadratic program.
 */
export function maxSharpe(cov: number[][], mu: number[]): number[] {
  const n = cov.length;
  if (n === 0) return [];
  const inv = ridgeInvert(cov);
  if (!inv) return clipRenorm(mu.map(() => 1));
  const w = mul(inv, mu);
  return clipRenorm(w);
}

/**
 * Equal risk contribution by cyclic coordinate descent.
 * Each step solves cov_ii w_i² + rest·w_i − b = 0 for the positive root.
 */
export function riskParity(cov: number[][], iters = 400): number[] {
  const n = cov.length;
  if (n === 0) return [];
  let w = new Array<number>(n).fill(1 / n);
  for (let t = 0; t < iters; t++) {
    const sigmaW = mul(cov, w);
    const total = w.reduce((s, wi, i) => s + wi * sigmaW[i], 0);
    const b = total / n;
    for (let i = 0; i < n; i++) {
      let rest = 0;
      for (let j = 0; j < n; j++) if (j !== i) rest += cov[i][j] * w[j];
      const a = cov[i][i];
      if (a <= 0) continue;
      const disc = rest * rest + 4 * a * b;
      w[i] = disc <= 0 ? 0 : (-rest + Math.sqrt(disc)) / (2 * a);
    }
    const s = w.reduce((a, b) => a + b, 0);
    if (s > 0) w = w.map((v) => v / s);
  }
  return clipRenorm(w);
}
