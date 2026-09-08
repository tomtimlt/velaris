/**
 * ACF, PACF (Durbin-Levinson), Ljung-Box.
 */
import { mean } from "./basic";
import { chi2Survival } from "./distributions";

export function acf(xs: number[], maxLag: number): number[] {
  const n = xs.length;
  const m = mean(xs);
  let denom = 0;
  for (const x of xs) {
    const d = x - m;
    denom += d * d;
  }
  const out = new Array<number>(maxLag + 1).fill(0);
  out[0] = 1;
  if (denom === 0) return out;
  for (let k = 1; k <= maxLag; k++) {
    let num = 0;
    for (let i = k; i < n; i++) num += (xs[i] - m) * (xs[i - k] - m);
    out[k] = num / denom;
  }
  return out;
}

/**
 * Durbin-Levinson PACF. `pacf[0]` is 1; `pacf[1] === acf[1]`.
 */
export function pacf(xs: number[], maxLag: number): number[] {
  const rho = acf(xs, maxLag);
  const phi: number[][] = [];
  const out = new Array<number>(maxLag + 1).fill(0);
  out[0] = 1;
  for (let n = 1; n <= maxLag; n++) {
    phi[n] = new Array<number>(n + 1).fill(0);
    let num = rho[n];
    let den = 1;
    for (let k = 1; k < n; k++) {
      num -= phi[n - 1][k] * rho[n - k];
      den -= phi[n - 1][k] * rho[k];
    }
    const pn = den === 0 ? 0 : num / den;
    phi[n][n] = pn;
    for (let k = 1; k < n; k++) {
      phi[n][k] = phi[n - 1][k] - pn * phi[n - 1][n - k];
    }
    out[n] = pn;
  }
  return out;
}

export type LjungBox = { q: number; p: number; lags: number };

export function ljungBox(xs: number[], lags: number): LjungBox {
  const n = xs.length;
  const h = Math.max(1, Math.min(lags, n - 2));
  const rho = acf(xs, h);
  let q = 0;
  for (let k = 1; k <= h; k++) {
    q += (rho[k] * rho[k]) / (n - k);
  }
  q *= n * (n + 2);
  return { q, p: chi2Survival(q, h), lags: h };
}
