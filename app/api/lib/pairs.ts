/**
 * Pair construction, intra-class screener, z-score mean-reversion backtest.
 * 41 assets → 820 pairs; default scope is one class (FX = 378) so the first
 * paint is cheap. Histories are assumed already fetched.
 */
import { ASSETS, type AssetClass } from "./assets";
import { alignByDate, pearson, type DatedSeries } from "./stats/basic";
import { engleGranger, halfLife, hedgeRatio } from "./stats/cointegration";
import { rollingMean, rollingStdev } from "./stats/rolling";

export type PairRow = {
  a: string;
  b: string;
  klass: string;
  n: number;
  corr: number;
  beta: number;
  adfT: number;
  cointegrated: boolean;
  halfLife: number | null;
  score: number;
};

/**
 * Lag cap for the screener's ADF.
 *
 * Measured on 820 pairs of 250 points: a fixed lag of 1 runs in ~107 ms, the
 * unbounded Schwert search (p_max = 15) in ~3730 ms, and a cap of 4 in
 * ~408 ms. Daily spreads pick 0-4 lags in practice, so the cap costs almost
 * no power and keeps a cold screen under half a second. The single-pair view
 * runs the unbounded search.
 */
const SCREEN_MAX_LAG = 4;

export type PairScope = "class" | "all";

function assetClass(key: string): AssetClass | undefined {
  return ASSETS.find((a) => a.key === key)?.klass;
}

export function zscore(xs: number[], window: number): (number | null)[] {
  const mu = rollingMean(xs, window);
  const sd = rollingStdev(xs, window);
  return xs.map((v, i) => {
    const s = sd[i];
    const m = mu[i];
    if (s == null || m == null || s === 0) return null;
    return (v - m) / s;
  });
}

export function screenPairs(
  histories: Record<string, DatedSeries | null>,
  opts: { scope: PairScope; klass?: AssetClass; minN?: number } = { scope: "class", klass: "forex" },
): PairRow[] {
  const minN = opts.minN ?? 60;
  let keys = Object.keys(histories).filter((k) => histories[k] != null && (histories[k]?.closes.length ?? 0) > minN);
  if (opts.scope === "class") {
    const klass = opts.klass ?? "forex";
    keys = keys.filter((k) => assetClass(k) === klass);
  }
  keys.sort();
  const rows: PairRow[] = [];
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = keys[i];
      const b = keys[j];
      const ha = histories[a];
      const hb = histories[b];
      if (!ha || !hb) continue;
      if (opts.scope === "all" && assetClass(a) !== assetClass(b)) {
        // Cross-class pairs are allowed in "all"; keep going.
      } else if (opts.scope === "class" && assetClass(a) !== assetClass(b)) {
        continue;
      }
      const aligned = alignByDate([ha, hb]);
      if (aligned.dates.length < minN) continue;
      const y = aligned.closes[0];
      const x = aligned.closes[1];
      const eg = engleGranger(y, x, "auto", SCREEN_MAX_LAG);
      const hl = halfLife(eg.residuals);
      const corr = pearson(y, x);
      const adfT = eg.adf.tStat;
      // Tradable: mean-reverting residual, finite half-life, not a trivial 1:1.
      const hlScore = hl == null ? 0 : 1 / (1 + hl);
      const score = (eg.adf.rejected.p5 ? 1 : 0) * (0.5 + 0.5 * hlScore) + 0.15 * Math.abs(corr);
      rows.push({
        a,
        b,
        klass: assetClass(a) ?? "",
        n: aligned.dates.length,
        corr,
        beta: eg.beta,
        adfT,
        cointegrated: eg.adf.rejected.p5,
        halfLife: hl,
        score,
      });
    }
  }
  rows.sort((p, q) => q.score - p.score);
  return rows;
}

export type PairBacktest = {
  dates: string[];
  spread: number[];
  z: (number | null)[];
  equity: number[];
  trades: number;
  winRate: number;
  total: number;
};

/**
 * Signal at bar i (z-score) is applied to the next spread change — no
 * look-ahead on the residual increment.
 */
export function zscoreBacktest(
  spread: number[],
  dates: string[],
  lookback: number,
  entry = 2,
  exit = 0.5,
): PairBacktest {
  const z = zscore(spread, lookback);
  const n = spread.length;
  const equity = new Array<number>(n).fill(0);
  let pos = 0;
  let running = 0;
  let trades = 0;
  let wins = 0;
  let entryLevel = 0;
  equity[0] = 0;
  for (let i = 1; i < n; i++) {
    const zi = z[i - 1];
    let desired = pos;
    if (zi != null) {
      if (pos === 0) {
        if (zi > entry) desired = -1;
        else if (zi < -entry) desired = 1;
      } else if (Math.abs(zi) < exit) {
        desired = 0;
      }
    }
    const pnl = pos * (spread[i] - spread[i - 1]);
    running += pnl;
    if (desired !== pos) {
      if (pos !== 0) {
        trades += 1;
        if (pos === 1 ? spread[i] > entryLevel : spread[i] < entryLevel) wins += 1;
      }
      if (desired !== 0) entryLevel = spread[i];
      pos = desired;
    }
    equity[i] = running;
  }
  if (pos !== 0) {
    trades += 1;
    if (pos === 1 ? spread[n - 1] > entryLevel : spread[n - 1] < entryLevel) wins += 1;
  }
  return {
    dates,
    spread,
    z,
    equity,
    trades,
    winRate: trades === 0 ? 0 : wins / trades,
    total: running,
  };
}

export function pairSpread(y: DatedSeries, x: DatedSeries): { dates: string[]; spread: number[]; beta: number; intercept: number } {
  const aligned = alignByDate([y, x]);
  // The spread needs the hedge, not the unit-root test — skip the ADF entirely.
  const h = hedgeRatio(aligned.closes[0], aligned.closes[1]);
  return { dates: aligned.dates, spread: h.residuals, beta: h.beta, intercept: h.intercept };
}
