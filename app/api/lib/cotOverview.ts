/**
 * COT overview — percentiles, flow, reversal and class crowding derived
 * from the weekly CFTC series.
 */
import {
  COT_CATALOG,
  COT_CLASSES,
  COT_CLASS_LABEL,
  deriveUsdSeries,
  fetchCotHistory,
  type CotClass,
  type CotPoint,
  type CotSeries,
} from "./cot";

export type ExtremeTag = "CRWD LONG" | "CRWD SHORT" | "ELEV LONG" | "ELEV SHORT" | "NEUTRAL";
export type FlowTag = "Long Build" | "Short Build" | "Long Liq" | "Short Cover" | "Unchanged";
export type ReversalTag = "HIGH" | "MEDIUM" | "LOW";
export type RiskTag = "ELEVATED" | "MODERATE" | "LOW";
export type BiasLabel =
  | "STRONGLY BULLISH"
  | "BULLISH"
  | "NEUTRAL"
  | "BEARISH"
  | "STRONGLY BEARISH";
export type OiTrend = "EXPANDING" | "STABLE" | "CONTRACTING";

export type CotYears = 1 | 2 | 3 | 5;

const USD_META = { klass: "forex" as CotClass, label: "US Dollar" };

export function metaOf(key: string): { klass: CotClass; label: string } {
  if (key === "USD") return USD_META;
  return COT_CATALOG[key] ?? { klass: "forex", label: key };
}

/** Minimum expanding-window size before a history percentile is emitted. */
export const MIN_PERCENTILE_SAMPLE = 8;

/**
 * Symmetric rank of `value` in `sample`, 0–100: average of the strict-below
 * and at-or-below ranks. The unique max is no longer pinned at 100, and the
 * unique min can fall to `50/n` (reachable for CRWD SHORT once n ≥ 8).
 */
export function percentileOf(value: number, sample: number[]): number {
  if (sample.length === 0) return 50;
  let below = 0;
  let equal = 0;
  for (const v of sample) {
    if (v < value) below += 1;
    else if (v === value) equal += 1;
  }
  return Math.round(((below + equal / 2) / sample.length) * 100);
}

/** Expanding-window percentile, or `null` until the sample is large enough. */
export function expandingPercentile(value: number, prefix: number[]): number | null {
  if (prefix.length < MIN_PERCENTILE_SAMPLE) return null;
  return percentileOf(value, prefix);
}

export function extremeOf(pct: number): ExtremeTag {
  if (pct >= 90) return "CRWD LONG";
  if (pct >= 75) return "ELEV LONG";
  if (pct <= 10) return "CRWD SHORT";
  if (pct <= 25) return "ELEV SHORT";
  return "NEUTRAL";
}

export function isCrowded(tag: ExtremeTag): boolean {
  return tag === "CRWD LONG" || tag === "CRWD SHORT";
}

export function isElevated(tag: ExtremeTag): boolean {
  return tag === "ELEV LONG" || tag === "ELEV SHORT" || isCrowded(tag);
}

export function flowOf(dL: number, dS: number): FlowTag {
  const eps = 50; // raw contracts — noise floor
  const longMove = Math.abs(dL) < eps ? 0 : dL;
  const shortMove = Math.abs(dS) < eps ? 0 : dS;
  if (longMove === 0 && shortMove === 0) return "Unchanged";
  if (Math.abs(longMove) >= Math.abs(shortMove)) {
    return longMove > 0 ? "Long Build" : "Long Liq";
  }
  return shortMove > 0 ? "Short Build" : "Short Cover";
}

export function biasLabelOf(bias: number): BiasLabel {
  if (bias >= 0.5) return "STRONGLY BULLISH";
  if (bias >= 0.15) return "BULLISH";
  if (bias <= -0.5) return "STRONGLY BEARISH";
  if (bias <= -0.15) return "BEARISH";
  return "NEUTRAL";
}

export function oiTrendOf(changePct: number): OiTrend {
  if (changePct > 1.5) return "EXPANDING";
  if (changePct < -1.5) return "CONTRACTING";
  return "STABLE";
}

export function riskOf(extremeShare: number, crowding: number, absBias: number): RiskTag {
  if (extremeShare >= 0.4 && absBias >= 0.3) return "ELEVATED";
  if (crowding >= 60 && extremeShare >= 0.25) return "ELEVATED";
  if (extremeShare >= 0.2 || crowding >= 45) return "MODERATE";
  return "LOW";
}

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function stdev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  let sum = 0;
  for (const x of xs) sum += (x - m) ** 2;
  return Math.sqrt(sum / (xs.length - 1));
}

function zScore(value: number, sample: number[]): number {
  const s = stdev(sample);
  if (s === 0) return 0;
  return (value - mean(sample)) / s;
}

/** Net-long % per week over the last `n` completed steps. */
function velocityAt(pcts: number[], end: number, n = 4): number {
  const start = end - n;
  if (start < 0) return 0;
  return (pcts[end] - pcts[start]) / n;
}

function streakOf(pcts: number[]): number {
  if (pcts.length < 2) return 0;
  const last = pcts[pcts.length - 1] - pcts[pcts.length - 2];
  if (last === 0) return 0;
  const dir = Math.sign(last);
  let n = 1;
  for (let i = pcts.length - 2; i >= 1; i--) {
    const d = pcts[i] - pcts[i - 1];
    if (Math.sign(d) !== dir) break;
    n += 1;
  }
  return dir * n;
}

function windowPoints(points: CotPoint[], years: CotYears): CotPoint[] {
  const weeks = years * 52;
  return points.length <= weeks ? points : points.slice(points.length - weeks);
}

export type CrowdedPos = { key: string; side: "long" | "short"; percentile: number };

export type ClassPulse = {
  klass: CotClass;
  label: string;
  risk: RiskTag;
  bias: number;
  biasLabel: BiasLabel;
  crowding: number;
  crowded: CrowdedPos[];
  history: { date: string; crowding: number; bias: number }[];
};

export type CotRow = {
  key: string;
  label: string;
  klass: CotClass;
  netLong: number;
  /** (long share − 50) / 50. −1 fully short, 0 flat, +1 fully long. */
  netBias: number;
  chg: number;
  percentile: number;
  extreme: ExtremeTag;
  extremeEntered: boolean;
  velocity: number;
  accel: number;
  flow: FlowTag;
  reversal: ReversalTag;
  reversalFactors: string[];
  streak: number;
  dL: number;
  dS: number;
  zScore: number;
  oi: number;
  oiChangePct: number;
  oiTrend: OiTrend;
  history: { date: string; netLong: number; percentile: number | null }[];
};

export type CotOverview = {
  reportDate: string;
  years: CotYears;
  classes: ClassPulse[];
  rows: CotRow[];
};

function classifySeries(s: CotSeries, years: CotYears): CotRow | null {
  const pts = windowPoints(s.points, years);
  if (pts.length < 8) return null;
  const pcts = pts.map((p) => p.longPct);
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const netLong = last.longPct;
  const chg = netLong - prev.longPct;
  const percentile = percentileOf(netLong, pcts);
  const prevPct = percentileOf(prev.longPct, pcts.slice(0, -1));
  const extreme = extremeOf(percentile);
  const prevExtreme = extremeOf(prevPct);
  const extremeEntered = extreme !== "NEUTRAL" && extreme !== prevExtreme;

  const velocity = velocityAt(pcts, pcts.length - 1);
  const prevVel = velocityAt(pcts, pcts.length - 2);
  const accel = velocity - prevVel;
  const dL = last.long - prev.long;
  const dS = last.short - prev.short;
  const flow = flowOf(dL, dS);
  const streak = streakOf(pcts);
  const oiChangePct = prev.openInterest > 0 ? ((last.openInterest - prev.openInterest) / prev.openInterest) * 100 : 0;
  const oiTrend = oiTrendOf(oiChangePct);

  const factors: string[] = [];
  if (isCrowded(extreme)) factors.push("EXTREME PERCENTILE");
  else if (isElevated(extreme)) factors.push("ELEVATED PERCENTILE");
  if (Math.abs(streak) >= 4) factors.push("LONG STREAK");
  if (oiTrend === "CONTRACTING") factors.push("OI CONTRACTING");
  if (isCrowded(extreme) && (flow === "Long Build" || flow === "Short Build")) {
    factors.push("CROWDED BUILD");
  }

  let reversal: ReversalTag = "LOW";
  if (isCrowded(extreme) && (Math.abs(streak) >= 4 || oiTrend === "CONTRACTING")) reversal = "HIGH";
  else if (isCrowded(extreme) || (isElevated(extreme) && (Math.abs(streak) >= 3 || oiTrend === "CONTRACTING"))) {
    reversal = "MEDIUM";
  }

  const history = pts.map((p, i) => ({
    date: p.date,
    netLong: p.longPct,
    percentile: expandingPercentile(p.longPct, pcts.slice(0, i + 1)),
  }));

  const { klass, label } = metaOf(s.key);

  return {
    key: s.key,
    label,
    klass,
    netLong,
    netBias: (netLong - 50) / 50,
    chg,
    percentile,
    extreme,
    extremeEntered,
    velocity,
    accel,
    flow,
    reversal,
    reversalFactors: reversal === "LOW" ? [] : factors,
    streak,
    dL,
    dS,
    zScore: zScore(netLong, pcts),
    oi: last.openInterest,
    oiChangePct,
    oiTrend,
    history,
  };
}

function classHistory(rows: CotRow[]): { date: string; crowding: number; bias: number }[] {
  const dates = [...new Set(rows.flatMap((r) => r.history.map((h) => h.date)))].sort();
  const byKey = new Map(rows.map((r) => [r.key, new Map(r.history.map((h) => [h.date, h]))]));
  const out: { date: string; crowding: number; bias: number }[] = [];
  for (const date of dates) {
    const pts: { percentile: number; netLong: number }[] = [];
    for (const r of rows) {
      const h = byKey.get(r.key)?.get(date);
      if (!h || h.percentile == null) continue;
      pts.push({ percentile: h.percentile, netLong: h.netLong });
    }
    if (pts.length === 0) continue;
    out.push({
      date,
      crowding: mean(pts.map((p) => Math.abs(p.percentile - 50) * 2)),
      bias: mean(pts.map((p) => (p.netLong - 50) / 50)),
    });
  }
  return out;
}

function pulseFor(klass: CotClass, rows: CotRow[]): ClassPulse {
  const crowded: CrowdedPos[] = rows
    .filter((r) => isCrowded(r.extreme))
    .map((r) => ({
      key: r.key,
      side: r.extreme === "CRWD LONG" ? ("long" as const) : ("short" as const),
      percentile: r.percentile,
    }))
    .sort((a, b) => b.percentile - a.percentile || a.key.localeCompare(b.key));

  const crowding = rows.length === 0 ? 0 : mean(rows.map((r) => Math.abs(r.percentile - 50) * 2));
  const bias = rows.length === 0 ? 0 : mean(rows.map((r) => (r.netLong - 50) / 50));
  const extremeShare = rows.length === 0 ? 0 : rows.filter((r) => isCrowded(r.extreme)).length / rows.length;

  return {
    klass,
    label: COT_CLASS_LABEL[klass],
    risk: riskOf(extremeShare, crowding, Math.abs(bias)),
    bias,
    biasLabel: biasLabelOf(bias),
    crowding,
    crowded,
    history: classHistory(rows),
  };
}

export async function computeCotOverview(years: CotYears): Promise<CotOverview> {
  const weeks = years * 52 + 4;
  const series = await fetchCotHistory(Object.keys(COT_CATALOG), weeks);
  const usd = deriveUsdSeries(series);
  const all = usd ? [usd, ...series] : series;

  const rows = all
    .map((s) => classifySeries(s, years))
    .filter((r): r is CotRow => r != null)
    .sort((a, b) => a.key.localeCompare(b.key));

  const classes = COT_CLASSES.map((klass) => pulseFor(klass, rows.filter((r) => r.klass === klass))).filter(
    (c) => rows.some((r) => r.klass === c.klass),
  );

  const reportDate = rows.reduce((d, r) => {
    const last = r.history[r.history.length - 1]?.date;
    return last && last > d ? last : d;
  }, "");

  return { reportDate, years, classes, rows };
}
