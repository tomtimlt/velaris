/**
 * OLS via the normal equations, inverted with the shared Gauss-Jordan
 * routine in microstructure.ts.
 */
import { invertMatrix } from "../microstructure";
import { studentTPvalue } from "./distributions";

export type OlsResult = {
  coefficients: number[];
  se: number[];
  t: number[];
  p: number[];
  r2: number;
  adjR2: number;
  n: number;
  df: number;
  residuals: number[];
  fitted: number[];
};

export function withIntercept(x: number[]): number[][] {
  return x.map((v) => [1, v]);
}

function xtx(X: number[][]): number[][] {
  const n = X.length;
  const k = X[0]?.length ?? 0;
  const out = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < n; i++) {
    const row = X[i];
    for (let a = 0; a < k; a++) {
      const va = row[a];
      for (let b = a; b < k; b++) {
        out[a][b] += va * row[b];
      }
    }
  }
  for (let a = 0; a < k; a++) for (let b = 0; b < a; b++) out[a][b] = out[b][a];
  return out;
}

function xty(X: number[][], y: number[]): number[] {
  const k = X[0]?.length ?? 0;
  const out = new Array<number>(k).fill(0);
  for (let i = 0; i < X.length; i++) {
    const yi = y[i];
    const row = X[i];
    for (let a = 0; a < k; a++) out[a] += row[a] * yi;
  }
  return out;
}

/**
 * `X` is the design matrix (include a column of ones for an intercept).
 * `y.length` must equal `X.length`.
 */
export function ols(y: number[], X: number[][]): OlsResult {
  const n = y.length;
  const k = X[0]?.length ?? 0;
  if (n === 0 || k === 0 || X.length !== n) {
    throw new Error("OLS: empty or mismatched design");
  }
  if (n <= k) throw new Error("OLS: not enough observations");
  const inv = invertMatrix(xtx(X));
  if (!inv) throw new Error("OLS: singular design matrix");
  const rhs = xty(X, y);
  const coefficients = inv.map((row) => row.reduce((s, v, j) => s + v * rhs[j], 0));
  const fitted = X.map((row) => row.reduce((s, v, j) => s + v * coefficients[j], 0));
  const residuals = y.map((yi, i) => yi - fitted[i]);
  let ssr = 0;
  let sst = 0;
  const ybar = y.reduce((s, v) => s + v, 0) / n;
  for (let i = 0; i < n; i++) {
    ssr += residuals[i] * residuals[i];
    const d = y[i] - ybar;
    sst += d * d;
  }
  const df = n - k;
  const sigma2 = ssr / df;
  const se = inv.map((row, i) => Math.sqrt(Math.max(0, row[i] * sigma2)));
  const t = coefficients.map((b, i) => (se[i] === 0 ? 0 : b / se[i]));
  const p = t.map((ti) => studentTPvalue(ti, df));
  const r2 = sst === 0 ? 1 : 1 - ssr / sst;
  const adjR2 = 1 - (1 - r2) * ((n - 1) / df);
  return { coefficients, se, t, p, r2, adjR2, n, df, residuals, fitted };
}

export function olsSimple(y: number[], x: number[]): OlsResult {
  return ols(y, withIntercept(x));
}
