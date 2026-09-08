/**
 * Augmented Dickey-Fuller, constant-only specification.
 *
 * Critical values are MacKinnon (2010) response-surface rows for τ_c — not
 * Student-t. CV = β∞ + β1/T + β2/T² + β3/T³ with T = regression nobs.
 */
import { ols } from "./regression";

/**
 * Number of series in the system the tested variable comes from.
 *
 * 1 for an observed series. 2 for the residual of a two-variable cointegrating
 * regression: the hedge ratio was estimated, which pulls the residual toward
 * stationarity and makes the N=1 thresholds far too easy to clear. Measured on
 * 400 independent random-walk pairs, the N=1 row rejects 13.5% of the time at a
 * nominal 5%; the N=2 row rejects 4.0-4.75%.
 */
export type Nseries = 1 | 2;

/** MacKinnon (2010) Table 2, τ_c (constant, no trend), rows 1% / 5% / 10%. */
const TAU_C: Record<Nseries, readonly (readonly number[])[]> = {
  1: [
    [-3.43035, -6.5393, -16.786, -79.433],
    [-2.86154, -2.8903, -4.234, -40.04],
    [-2.56677, -1.5384, -2.809, 0],
  ],
  2: [
    [-3.89644, -10.9519, -33.527, 0],
    [-3.33613, -6.1101, -6.823, 0],
    [-3.04445, -4.2412, -2.72, 0],
  ],
};

function surface(beta: readonly number[], T: number): number {
  const inv = 1 / T;
  return beta[0] + beta[1] * inv + beta[2] * inv * inv + beta[3] * inv * inv * inv;
}

export type MackinnonCrit = { p1: number; p5: number; p10: number };

export function mackinnonCrit(nobs: number, nSeries: Nseries = 1): MackinnonCrit {
  const T = Math.max(nobs, 8);
  const rows = TAU_C[nSeries];
  return { p1: surface(rows[0], T), p5: surface(rows[1], T), p10: surface(rows[2], T) };
}

export type AdfResult = {
  tStat: number;
  beta: number;
  lags: number;
  nobs: number;
  nSeries: Nseries;
  critical: MackinnonCrit;
  rejected: { p1: boolean; p5: boolean; p10: boolean };
};

export type AdfOptions = {
  /** Caps the AIC lag search. The pair screener trades power for speed here. */
  maxLag?: number;
  /** 2 when `y` is a cointegrating-regression residual. See `Nseries`. */
  nSeries?: Nseries;
};

/** Degrees of freedom the truncated regression must keep beyond its parameters. */
const MIN_DF = 8;

/**
 * Schwert's upper bound, `12·(T/100)^¼`, trimmed so the truncated sample still
 * leaves MIN_DF degrees of freedom. `cap` lets a caller trade power for speed:
 * the pair screener fits thousands of these, where 15 candidate orders per pair
 * is not worth the wait.
 */
export function schwertMaxLag(n: number, cap = Infinity): number {
  const rule = Math.floor(12 * Math.pow(n / 100, 0.25));
  // Every candidate is fitted on n−1−pMax rows against pMax+2 parameters.
  const affordable = Math.floor((n - 1 - MIN_DF - 2) / 2);
  return Math.max(0, Math.min(rule, affordable, Math.floor(cap)));
}

/**
 * Δy_t = α + β y_{t−1} + Σ γ_i Δy_{t−i}, for t from `start`.
 *
 * `start` is a parameter rather than `L + 1` because the lag-selection loop must
 * hold the sample fixed: an AIC computed on a different number of rows for each
 * candidate is not comparable, and comparing them anyway biases the choice
 * toward short lags.
 */
function design(y: number[], L: number, start: number): { Y: number[]; X: number[][] } {
  const Y: number[] = [];
  const X: number[][] = [];
  for (let t = start; t < y.length; t++) {
    Y.push(y[t] - y[t - 1]);
    const row = [1, y[t - 1]];
    for (let i = 1; i <= L; i++) row.push(y[t - i] - y[t - i - 1]);
    X.push(row);
  }
  return { Y, X };
}

/** AIC of the lag-`L` fit on the sample starting at `start`; Infinity if unfittable. */
function aicAt(y: number[], L: number, start: number): number {
  const { Y, X } = design(y, L, start);
  if (Y.length <= L + 2) return Infinity;
  try {
    const fit = ols(Y, X);
    let ssr = 0;
    for (const r of fit.residuals) ssr += r * r;
    // A perfect fit is degenerate; ties resolve to the shortest lag downstream.
    if (!(ssr > 0)) return -Infinity;
    return Y.length * Math.log(ssr / Y.length) + 2 * (L + 2);
  } catch {
    return Infinity;
  }
}

/**
 * Δy_t = α + β y_{t−1} + Σ γ_i Δy_{t−i}.
 * Reject unit root when t(β) is more negative than the MacKinnon critical value.
 *
 * `lags` defaults to AIC selection over 0…Schwert. A fixed order is the wrong
 * default on real price data: residual autocorrelation left in the error term
 * deflates the standard error of β and tips the t-stat toward rejecting the
 * unit root — reporting cointegration that is not there.
 */
export function adfTest(
  y: number[],
  lags: number | "auto" = "auto",
  opts: AdfOptions = {},
): AdfResult {
  const n = y.length;
  const maxLag = opts.maxLag ?? Infinity;
  const nSeries = opts.nSeries ?? 1;

  const unfittable = (L: number): AdfResult => ({
    tStat: 0,
    beta: 0,
    lags: L,
    nobs: 0,
    nSeries,
    critical: mackinnonCrit(8, nSeries),
    rejected: { p1: false, p5: false, p10: false },
  });

  let L: number;
  if (lags === "auto") {
    const pMax = schwertMaxLag(n, maxLag);
    if (n < pMax + 2 + MIN_DF) return unfittable(0);
    let best = 0;
    let bestAic = Infinity;
    for (let cand = 0; cand <= pMax; cand++) {
      const aic = aicAt(y, cand, pMax + 1);
      if (aic < bestAic) {
        bestAic = aic;
        best = cand;
      }
    }
    L = best;
  } else {
    L = Math.max(0, Math.floor(lags));
  }

  if (n < L + 8) return unfittable(L);

  // Refit on the full sample the chosen order allows: the truncation above
  // existed only to make the candidates comparable.
  const { Y, X } = design(y, L, L + 1);
  if (Y.length <= L + 2) return unfittable(L);
  let fit;
  try {
    fit = ols(Y, X);
  } catch {
    return unfittable(L);
  }
  const beta = fit.coefficients[1];
  const tStat = fit.t[1];
  const critical = mackinnonCrit(Y.length, nSeries);
  return {
    tStat,
    beta,
    lags: L,
    nobs: Y.length,
    nSeries,
    critical,
    rejected: {
      p1: tStat < critical.p1,
      p5: tStat < critical.p5,
      p10: tStat < critical.p10,
    },
  };
}
