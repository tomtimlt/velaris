/**
 * Microstructure — vol regime heatmap + cross-asset network.
 *
 * Two readings over the shared asset catalogue:
 *
 *  - Vol regime: each asset's annualized realized vol at 5d / 21d / 63d / 252d
 *    horizons, placed as a percentile of its own 5-year history. Also emits
 *    the per-horizon distribution bands (p10…p90) behind the drawer vol cone.
 *
 *  - Network: intraday bars (1m / 5m / 15m) turned into a partial-correlation
 *    graph — co-movement with the common factor removed — plus short-horizon
 *    lead-lag arrows between pairs that co-move. Computed live; the client
 *    filters by ρ floor without refetching.
 */
import { coreAssets } from "./assets";
import { fetchHistories } from "./history";
import { fetchYahooHistories } from "./providers";

export const VOL_HORIZONS = [5, 21, 63, 252] as const;
export type VolHorizon = (typeof VOL_HORIZONS)[number];

export type VolBand = "compressed" | "low" | "normal" | "elevated" | "stretched";

export type VolCell = { vol: number; pct: number; band: VolBand };

export type VolConeHorizon = {
  h: VolHorizon;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  current: number;
  pct: number;
  band: VolBand;
};

export type VolRow = {
  key: string;
  klass: string;
  cells: Partial<Record<`${VolHorizon}d`, VolCell>>;
};

export type VolRegimeResult = {
  rows: VolRow[];
  cones: Record<
    string,
    { from: string; to: string; samples: number; horizons: VolConeHorizon[] }
  >;
  distribution: Record<VolBand, number>;
  dominantBand: VolBand;
  pctExtended: number; // stretched + elevated share of cells, %
  pctCompressed: number; // compressed + low share of cells, %
  cellCount: number;
  assetCount: number;
};

export type NetworkLink = { source: string; target: string; rho: number; backbone: boolean };
export type NetworkLead = {
  source: string;
  target: string;
  lagMin: number;
  corr: number;
  rho: number;
};
export type NetworkNode = { key: string; klass: string; vol: number };

export type NetworkResult = {
  bars: BarSize;
  windowDays: number;
  from: string;
  to: string;
  barCount: number;
  nodes: NetworkNode[];
  links: NetworkLink[];
  leads: NetworkLead[];
};

export type BarSize = "1m" | "5m" | "15m";

export const BAR_MINUTES: Record<BarSize, number> = { "1m": 1, "5m": 5, "15m": 15 };

// ---------- Statistics ----------

/** Band thresholds on the percentile of current vol in its own history. */
export function bandFor(pct: number): VolBand {
  if (pct < 20) return "compressed";
  if (pct < 35) return "low";
  if (pct <= 65) return "normal";
  if (pct <= 85) return "elevated";
  return "stretched";
}

function logReturns(closes: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const prev = closes[i - 1];
    if (prev > 0 && closes[i] > 0) out.push(Math.log(closes[i] / prev));
    else out.push(0);
  }
  return out;
}

function stdev(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  let mean = 0;
  for (const v of values) mean += v;
  mean /= n;
  let acc = 0;
  for (const v of values) acc += (v - mean) * (v - mean);
  return Math.sqrt(acc / (n - 1));
}

/** Annualized realized vol (%) from the last `h` daily log returns. */
function realizedVol(returns: number[], end: number, h: number): number {
  const slice = returns.slice(Math.max(0, end - h + 1), end + 1);
  return stdev(slice) * Math.sqrt(252) * 100;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/** Rank of `v` inside `sorted`, as a 0-100 percentile. */
export function percentileOf(sorted: number[], v: number): number {
  if (sorted.length === 0) return 50;
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= v) lo = mid + 1;
    else hi = mid;
  }
  return (lo / sorted.length) * 100;
}

/** Pearson from one pass over paired samples (indices pre-filtered by caller). */
function pearsonPairs(xs: number[], ys: number[]): { r: number; n: number } {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return { r: 0, n };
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
  return { r: den === 0 ? 0 : num / den, n };
}

/**
 * Matrix inverse via Gauss-Jordan with partial pivoting.
 * Returns null when a pivot vanishes (caller should have ridged).
 */
export function invertMatrix(matrix: number[][]): number[][] | null {
  const n = matrix.length;
  const a = matrix.map((row, i) => {
    const out = new Array<number>(2 * n).fill(0);
    for (let j = 0; j < n; j++) out[j] = row[j];
    out[n + i] = 1;
    return out;
  });

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    }
    if (Math.abs(a[pivot][col]) < 1e-12) return null;
    if (pivot !== col) [a[pivot], a[col]] = [a[col], a[pivot]];
    const inv = 1 / a[col][col];
    for (let j = 0; j < 2 * n; j++) a[col][j] *= inv;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = a[r][col];
      if (f === 0) continue;
      for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[col][j];
    }
  }
  return a.map((row) => row.slice(n));
}

/**
 * Partial correlations from a correlation matrix: invert (ridged) into the
 * precision matrix P, then ρ_partial(i,j) = -P[i,j] / √(P[i,i]·P[j,j]).
 * This removes every other series' linear influence — the "common factor"
 * behind index-wide risk-on/risk-off moves.
 */
export function partialCorrelations(corr: number[][], ridge = 0.02): number[][] | null {
  const n = corr.length;
  const ridged = corr.map((row, i) => row.map((v, j) => (i === j ? v + ridge : v)));
  const precision = invertMatrix(ridged);
  if (!precision) return null;
  const out = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const den = Math.sqrt(precision[i][i] * precision[j][j]);
      const v = den === 0 ? 0 : -precision[i][j] / den;
      out[i][j] = v;
      out[j][i] = v;
    }
    out[i][i] = 1;
  }
  return out;
}

/**
 * Maximum spanning forest over |weight| (Kruskal). Marks the edges that keep
 * the graph connected — drawn thicker client-side as the network backbone.
 */
export function backboneEdges(
  nodeCount: number,
  edges: { i: number; j: number; w: number }[],
): Set<string> {
  const parent = Array.from({ length: nodeCount }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const sorted = edges.slice().sort((a, b) => b.w - a.w);
  const keep = new Set<string>();
  for (const { i, j } of sorted) {
    const ri = find(i);
    const rj = find(j);
    if (ri === rj) continue;
    parent[ri] = rj;
    keep.add(`${i}:${j}`);
  }
  return keep;
}

// ---------- Vol regime (daily snapshot) ----------

const VOL_MIN_BARS = 300; // 252d horizon + a minimal distribution behind it
const CONE_MIN_OBS = 60;

export async function computeVolRegime(): Promise<VolRegimeResult> {
  const histories = await fetchHistories(
    coreAssets().map((a) => a.key),
    "5y",
    5 * 366,
  );

  const rows: VolRow[] = [];
  const cones: VolRegimeResult["cones"] = {};
  const distribution: Record<VolBand, number> = {
    compressed: 0,
    low: 0,
    normal: 0,
    elevated: 0,
    stretched: 0,
  };
  let cellCount = 0;

  for (const asset of coreAssets()) {
    const h = histories[asset.key];
    if (!h || h.closes.length < VOL_MIN_BARS) continue;
    const returns = logReturns(h.closes);

    const cells: VolRow["cells"] = {};
    const coneHorizons: VolConeHorizon[] = [];

    for (const horizon of VOL_HORIZONS) {
      if (returns.length < horizon + CONE_MIN_OBS) continue;
      const series: number[] = [];
      for (let t = horizon - 1; t < returns.length; t++) {
        series.push(realizedVol(returns, t, horizon));
      }
      const sorted = series.slice().sort((a, b) => a - b);
      const current = series[series.length - 1];
      const pct = percentileOf(sorted, current);
      const band = bandFor(pct);
      const round1 = (v: number) => Math.round(v * 10) / 10;

      cells[`${horizon}d`] = { vol: round1(current), pct: Math.round(pct), band };
      coneHorizons.push({
        h: horizon,
        p10: round1(quantile(sorted, 0.1)),
        p25: round1(quantile(sorted, 0.25)),
        p50: round1(quantile(sorted, 0.5)),
        p75: round1(quantile(sorted, 0.75)),
        p90: round1(quantile(sorted, 0.9)),
        current: round1(current),
        pct: Math.round(pct),
        band,
      });
      distribution[band] += 1;
      cellCount += 1;
    }

    rows.push({ key: asset.key, klass: asset.klass, cells });
    cones[asset.key] = {
      from: h.dates[0],
      to: h.dates[h.dates.length - 1],
      samples: h.closes.length,
      horizons: coneHorizons,
    };
  }

  const bands = Object.entries(distribution) as [VolBand, number][];
  const dominantBand = bands.reduce((best, cur) => (cur[1] > best[1] ? cur : best), bands[0])[0];

  return {
    rows,
    cones,
    distribution,
    dominantBand,
    pctExtended:
      cellCount === 0
        ? 0
        : Math.round(((distribution.stretched + distribution.elevated) / cellCount) * 100),
    pctCompressed:
      cellCount === 0 ? 0 : Math.round(((distribution.compressed + distribution.low) / cellCount) * 100),
    cellCount,
    assetCount: rows.length,
  };
}

// ---------- Cross-asset network (intraday, live) ----------

const MIN_REAL_BARS = 120; // below this a node adds noise, not signal
const MIN_PAIR_SAMPLES = 60;
const LINK_FLOOR = 0.12; // payload floor — the client's ρ slider starts at 0.30
const LEAD_LINK_FLOOR = 0.2; // lead-lag only tested on pairs that co-move
const LEAD_MAX_LAG = 3;

function yahooRangeFor(bars: BarSize, windowDays: number): string {
  // Yahoo caps 1m history at 7 days; 5m/15m reach 60 days.
  if (bars === "1m") return "7d";
  return windowDays <= 7 ? "7d" : "1mo";
}

export async function computeNetwork(bars: BarSize, windowDays: number): Promise<NetworkResult> {
  const range = yahooRangeFor(bars, windowDays);
  const raw = await fetchYahooHistories(
    coreAssets().map((a) => a.symbol),
    range,
    bars,
  );

  const cutoff = Date.now() - windowDays * 86400_000;
  const series = coreAssets().map((asset) => {
    const h: import("./providers").History | null = raw[asset.symbol] ?? null;
    if (!h) return null;
    const times: number[] = [];
    const closes: number[] = [];
    for (let i = 0; i < h.dates.length; i++) {
      const t = new Date(h.dates[i]).getTime();
      if (t < cutoff) continue;
      times.push(t);
      closes.push(h.closes[i]);
    }
    return times.length >= MIN_REAL_BARS
      ? { key: asset.key, klass: asset.klass, times, closes }
      : null;
  }).filter((s): s is NonNullable<typeof s> => s != null);

  if (series.length < 4) throw new Error("Not enough intraday history for a network");

  // Union time axis; each series carried forward, with a mask of real prints
  // so returns are only computed on bars the asset actually traded.
  const axis = [...new Set(series.flatMap((s) => s.times))].sort((a, b) => a - b);
  const T = axis.length;

  const returns: Float64Array[] = [];
  const masks: Uint8Array[] = [];
  for (const s of series) {
    const aligned = new Float64Array(T);
    const real = new Uint8Array(T);
    let carried = s.closes[0];
    let cursor = 0;
    for (let i = 0; i < T; i++) {
      const t = axis[i];
      while (cursor < s.times.length && s.times[cursor] <= t) {
        carried = s.closes[cursor];
        if (s.times[cursor] === t) real[i] = 1;
        cursor++;
      }
      aligned[i] = carried;
    }
    const r = new Float64Array(T);
    const rmask = new Uint8Array(T);
    for (let i = 1; i < T; i++) {
      if (real[i] === 1 && real[i - 1] === 1 && aligned[i - 1] > 0) {
        r[i] = Math.log(aligned[i] / aligned[i - 1]);
        rmask[i] = 1;
      }
    }
    returns.push(r);
    masks.push(rmask);
  }

  const N = series.length;

  // Pairwise correlation on bars where both assets printed.
  const corr: number[][] = Array.from({ length: N }, (_, i) =>
    Array.from({ length: N }, (__, j) => (i === j ? 1 : 0)),
  );
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      xs.length = 0;
      ys.length = 0;
      const mi = masks[i];
      const mj = masks[j];
      for (let t = 0; t < T; t++) {
        if (mi[t] === 1 && mj[t] === 1) {
          xs.push(returns[i][t]);
          ys.push(returns[j][t]);
        }
      }
      const { r, n } = pearsonPairs(xs, ys);
      if (n >= MIN_PAIR_SAMPLES) {
        corr[i][j] = r;
        corr[j][i] = r;
      }
    }
  }

  const partial = partialCorrelations(corr);
  if (!partial) throw new Error("Correlation matrix is singular");

  const rawEdges: { i: number; j: number; w: number }[] = [];
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      const rho = partial[i][j];
      if (Math.abs(rho) >= LINK_FLOOR) rawEdges.push({ i, j, w: Math.abs(rho) });
    }
  }
  const backbone = backboneEdges(N, rawEdges);

  const links: NetworkLink[] = rawEdges
    .map(({ i, j }) => ({
      source: series[i].key,
      target: series[j].key,
      rho: Math.round(partial[i][j] * 1000) / 1000,
      backbone: backbone.has(`${i}:${j}`),
    }))
    .sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho));

  // Lead-lag: on co-moving pairs, compare lagged correlations both ways.
  // A lead needs significance plus a clear asymmetry — otherwise the pair
  // just shares a driver hitting both at the same minute.
  const barMin = BAR_MINUTES[bars];
  const leads: NetworkLead[] = [];
  const fx: number[] = [];
  const fy: number[] = [];
  for (const { i, j, w } of rawEdges) {
    if (w < LEAD_LINK_FLOOR) continue;
    let best: { dir: 1 | -1; lag: number; corr: number; opp: number } | null = null;
    for (let lag = 1; lag <= LEAD_MAX_LAG; lag++) {
      // i leads j: r_i[t] vs r_j[t+lag]
      fx.length = 0;
      fy.length = 0;
      for (let t = 0; t + lag < T; t++) {
        if (masks[i][t] === 1 && masks[j][t + lag] === 1) {
          fx.push(returns[i][t]);
          fy.push(returns[j][t + lag]);
        }
      }
      const fwd = pearsonPairs(fx, fy);
      // j leads i: r_j[t] vs r_i[t+lag]
      fx.length = 0;
      fy.length = 0;
      for (let t = 0; t + lag < T; t++) {
        if (masks[j][t] === 1 && masks[i][t + lag] === 1) {
          fx.push(returns[j][t]);
          fy.push(returns[i][t + lag]);
        }
      }
      const bwd = pearsonPairs(fx, fy);
      for (const cand of [
        { dir: 1 as const, lag, corr: fwd.r, opp: Math.abs(bwd.r), n: fwd.n },
        { dir: -1 as const, lag, corr: bwd.r, opp: Math.abs(fwd.r), n: bwd.n },
      ]) {
        if (cand.n < MIN_PAIR_SAMPLES) continue;
        const sig = 2.2 / Math.sqrt(cand.n);
        if (Math.abs(cand.corr) < sig) continue;
        if (best == null || Math.abs(cand.corr) > Math.abs(best.corr)) {
          best = { dir: cand.dir, lag, corr: cand.corr, opp: cand.opp };
        }
      }
    }
    if (best && Math.abs(best.corr) >= 1.5 * best.opp) {
      const [from, to] = best.dir === 1 ? [i, j] : [j, i];
      leads.push({
        source: series[from].key,
        target: series[to].key,
        lagMin: best.lag * barMin,
        corr: Math.round(best.corr * 1000) / 1000,
        rho: Math.round(partial[i][j] * 1000) / 1000,
      });
    }
  }

  // Node size: intraday realized vol, annualized from the observed bar cadence.
  const spanDays = Math.max((axis[T - 1] - axis[0]) / 86400_000, 0.5);
  const nodes: NetworkNode[] = series.map((s, i) => {
    let realCount = 0;
    const rs: number[] = [];
    for (let t = 0; t < T; t++) {
      if (masks[i][t] === 1) {
        realCount++;
        rs.push(returns[i][t]);
      }
    }
    const barsPerDay = realCount / spanDays;
    const vol = stdev(rs) * Math.sqrt(252 * barsPerDay) * 100;
    return { key: s.key, klass: s.klass, vol: Math.round(vol * 10) / 10 };
  });

  return {
    bars,
    windowDays,
    from: new Date(axis[0]).toISOString(),
    to: new Date(axis[T - 1]).toISOString(),
    barCount: T,
    nodes,
    links,
    leads,
  };
}
