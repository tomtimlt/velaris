/**
 * VaR / CVaR. Losses are stored as positive numbers. Historical is the
 * default; parametric and Cornish-Fisher sit beside it. 95% confidence.
 *
 * Expected shortfall of a loss distribution is at least VaR (the tail mean
 * cannot sit inside the quantile). The inequality is ES ≥ VaR, not ≤.
 */
import { kurtosis, mean, skewness, stdev } from "../stats/basic";
import { normalPdf, normalQuantile } from "../stats/distributions";

export function historicalVar(returns: number[], alpha = 0.95): number {
  return quantile(
    returns.map((r) => -r),
    alpha,
  );
}

export function expectedShortfall(returns: number[], alpha = 0.95): number {
  const losses = returns.map((r) => -r).sort((a, b) => a - b);
  if (losses.length === 0) return 0;
  const cut = quantile(losses, alpha);
  const tail = losses.filter((l) => l >= cut);
  if (tail.length === 0) return cut;
  return mean(tail);
}

export function parametricVar(returns: number[], alpha = 0.95): number {
  const mu = mean(returns);
  const sig = stdev(returns);
  const z = normalQuantile(1 - alpha);
  return -(mu + sig * z);
}

export function parametricEs(returns: number[], alpha = 0.95): number {
  const mu = mean(returns);
  const sig = stdev(returns);
  const z = normalQuantile(1 - alpha);
  const tail = normalPdf(z) / (1 - alpha);
  return -mu + sig * tail;
}

/**
 * Cornish-Fisher: the α-quantile of returns after a skew/kurtosis adjustment,
 * then flipped to a positive loss.
 */
export function cornishFisherVar(returns: number[], alpha = 0.95): number {
  const mu = mean(returns);
  const sig = stdev(returns);
  const s = skewness(returns);
  const k = kurtosis(returns);
  const z = normalQuantile(1 - alpha);
  const zcf =
    z +
    ((z * z - 1) * s) / 6 +
    ((z * z * z - 3 * z) * k) / 24 -
    ((2 * z * z * z - 5 * z) * s * s) / 36;
  return -(mu + sig * zcf);
}

export function quantile(xs: number[], p: number): number {
  if (xs.length === 0) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, (s.length - 1) * p));
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  if (lo === hi) return s[lo];
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
