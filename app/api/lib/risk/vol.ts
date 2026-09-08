import { mad as meanAbsDev, mean } from "../stats/basic";

/** EWMA variance of returns, RiskMetrics λ = 0.94. Returns daily σ. */
export function ewmaVol(returns: number[], lambda = 0.94): number {
  if (returns.length === 0) return 0;
  let v = returns[0] * returns[0];
  for (let i = 1; i < returns.length; i++) {
    const r = returns[i];
    v = lambda * v + (1 - lambda) * r * r;
  }
  return Math.sqrt(v);
}

export { meanAbsDev as mad };

export function drawdownSeries(equity: number[]): number[] {
  let peak = equity[0] ?? 1;
  return equity.map((e) => {
    if (e > peak) peak = e;
    return peak === 0 ? 0 : 1 - e / peak;
  });
}

export function averageDrawdown(equity: number[]): number {
  const dd = drawdownSeries(equity);
  if (dd.length === 0) return 0;
  return mean(dd);
}

/** Ulcer index: rms of percentage drawdown. */
export function ulcerIndex(equity: number[]): number {
  const dd = drawdownSeries(equity);
  if (dd.length === 0) return 0;
  let s = 0;
  for (const d of dd) s += d * d;
  return Math.sqrt(s / dd.length);
}

/** Conditional drawdown at risk — mean of the worst (1−α) drawdowns. */
export function cdar(equity: number[], alpha = 0.95): number {
  const dd = drawdownSeries(equity).slice().sort((a, b) => b - a);
  const n = Math.max(1, Math.ceil((1 - alpha) * dd.length));
  let s = 0;
  for (let i = 0; i < n; i++) s += dd[i];
  return s / n;
}

export function equityFromReturns(returns: number[]): number[] {
  const eq = [1];
  for (const r of returns) eq.push(eq[eq.length - 1] * (1 + r));
  return eq;
}
