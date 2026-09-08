/**
 * Engle-Granger: OLS hedge, then ADF on the residual. Half-life of an OU
 * fit on a spread: −ln 2 / ln(1+λ) in discrete time, null when λ ≥ 0.
 */
import { adfTest, type AdfResult } from "./adf";
import { olsSimple } from "./regression";

export type Hedge = {
  intercept: number;
  beta: number;
  residuals: number[];
  r2: number;
};

export function hedgeRatio(y: number[], x: number[]): Hedge {
  const fit = olsSimple(y, x);
  return {
    intercept: fit.coefficients[0],
    beta: fit.coefficients[1],
    residuals: fit.residuals,
    r2: fit.r2,
  };
}

export type EngleGranger = Hedge & { adf: AdfResult };

/**
 * The residual is tested with the N=2 critical values, not N=1: the hedge ratio
 * was fitted on this very sample, so the residual is mechanically closer to
 * stationary than an observed series would be. Using N=1 here over-rejects by
 * roughly threefold.
 *
 * `maxLag` caps the AIC search. The pair screener passes a small cap because it
 * runs this ~820 times; a single-pair view leaves it unbounded.
 */
export function engleGranger(
  y: number[],
  x: number[],
  lags: number | "auto" = "auto",
  maxLag = Infinity,
): EngleGranger {
  const h = hedgeRatio(y, x);
  return { ...h, adf: adfTest(h.residuals, lags, { maxLag, nSeries: 2 }) };
}

/**
 * Δs_t = α + λ s_{t−1} + ε. Mean-reverting iff λ < 0.
 *
 * Discrete half-life is ln(0.5) / ln(1+λ). An AR(1) with φ = 0.5 therefore
 * reports 1. Returns null — never 0 — when λ ≥ 0 (a trend, not a pull).
 */
export function halfLife(xs: number[]): number | null {
  if (xs.length < 8) return null;
  const y: number[] = [];
  const x: number[] = [];
  for (let i = 1; i < xs.length; i++) {
    y.push(xs[i] - xs[i - 1]);
    x.push(xs[i - 1]);
  }
  const fit = olsSimple(y, x);
  const lambda = fit.coefficients[1];
  if (!Number.isFinite(lambda) || lambda >= 0) return null;
  const phi = 1 + lambda;
  // φ ≥ 1 is a unit root / trend; φ ≤ 0 is not an AR(1) decay.
  if (!(phi > 0) || phi >= 1) return null;
  const hl = Math.log(0.5) / Math.log(phi);
  if (!Number.isFinite(hl) || hl <= 0) return null;
  return hl;
}
