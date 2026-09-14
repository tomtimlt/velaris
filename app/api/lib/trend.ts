/**
 * Trend Matrix — directional score −100…+100 per asset.
 *
 * Four categories (MACRO, POS, RISK, FLOW) are blended with weight
 * redistribution when a category has no applicable factor (e.g. POS on an
 * instrument without a COT contract). Pure helpers live here so the buckets,
 * z-scaling and regime rule can be tested without I/O.
 */
import { ASSETS, type Asset } from "./assets";
import { COT_CATALOG, deriveUsdSeries, fetchCotHistory, type CotPoint, type CotSeries } from "./cot";
import { fetchHistories } from "./history";
import { percentileOf } from "./microstructure";
import { fetchCommunityOutlook, historyOf, lookupSymbol, retailZ, type OutlookBook } from "./myfxbook";
import { mean } from "./stats/basic";

export { mean };

export type TrendClass = "FX" | "INDEX" | "METALS" | "COMMODITY" | "CRYPTO";
export type CategoryId = "MACRO" | "POS" | "RISK" | "FLOW";
export type Verdict = "EXTREME" | "STRONG" | "MODERATE" | "MILD" | "NEUTRAL";
export type Severity = "NOMINAL" | "ELEVATED" | "MEDIUM" | "HIGH" | "CRITICAL";
export type Regime = "RISK-ON" | "BALANCED" | "RISK-OFF";

export type TrendFactor = {
  id: string;
  name: string;
  z: number;
  score: number;
  pct: number;
  n: number;
  severity: Severity;
  drivers: string[];
};

export type TrendCategory = {
  id: CategoryId;
  score: number | null;
  delta: number | null;
  blurb: string;
  factors: TrendFactor[];
};

export type TrendRow = {
  key: string;
  label: string;
  name: string;
  klass: TrendClass;
  overall: number;
  verdict: Verdict;
  spark30: number[];
  history90: { date: string; value: number }[];
  vel: number;
  acc: number;
  pct: number;
  categories: TrendCategory[];
};

export type ClassChip = {
  klass: TrendClass;
  avg: number;
  up: number;
  down: number;
  total: number;
};

export type TrendMatrix = {
  asOf: string;
  regime: Regime;
  riskOnAvg: number;
  riskOnN: number;
  riskOffAvg: number;
  riskOffN: number;
  classes: ClassChip[];
  topBull: { key: string; overall: number; vel: number; verdict: Verdict }[];
  topBear: { key: string; overall: number; vel: number; verdict: Verdict }[];
  rows: TrendRow[];
};

export const CAT_WEIGHTS: Record<CategoryId, number> = {
  MACRO: 0.3,
  POS: 0.25,
  RISK: 0.2,
  FLOW: 0.25,
};

export const CLASS_ORDER: TrendClass[] = ["FX", "INDEX", "METALS", "COMMODITY", "CRYPTO"];

const RISK_ON: TrendClass[] = ["INDEX", "CRYPTO", "COMMODITY"];
const RISK_OFF: TrendClass[] = ["METALS"];
const SAFE_FX = new Set(["USDCHF", "USDJPY"]);

const CAT_BLURB: Record<CategoryId, string> = {
  MACRO: "Trend structure and relative currency impulse from price.",
  POS: "Retail community positioning (MyFXBook), else CFTC non-commercial.",
  RISK: "Own realised-vol regime — stretched vol leans defensive.",
  FLOW: "Short-horizon impulse and its acceleration.",
};

export function trendClassOf(asset: Asset): TrendClass {
  if (asset.klass === "forex") return "FX";
  if (asset.klass === "equities") return "INDEX";
  if (asset.klass === "crypto") return "CRYPTO";
  if (asset.key === "WTI") return "COMMODITY";
  return "METALS";
}

export function displayName(asset: Asset): string {
  if (asset.klass === "forex" && asset.key.length === 6) {
    return `${asset.key.slice(0, 3)}/${asset.key.slice(3)}`;
  }
  return asset.label;
}

export function verdictOf(score: number): Verdict {
  const a = Math.abs(score);
  if (a >= 80) return "EXTREME";
  if (a >= 60) return "STRONG";
  if (a >= 40) return "MODERATE";
  if (a >= 20) return "MILD";
  return "NEUTRAL";
}

export function severityOf(z: number): Severity {
  const a = Math.abs(z);
  if (a >= 2.5) return "CRITICAL";
  if (a >= 2) return "HIGH";
  if (a >= 1.5) return "MEDIUM";
  if (a >= 1) return "ELEVATED";
  return "NOMINAL";
}

/** Squash a z-score onto −100…+100 without clipping most of the mass. */
export function scoreFromZ(z: number): number {
  if (!Number.isFinite(z)) return 0;
  return Math.max(-100, Math.min(100, Math.tanh(z / 1.6) * 100));
}

/** Kept distinct from stats/basic's stdev: callers that already have the
 * mean (zOf below) pass it in to skip a second O(n) pass over the series. */
export function stdev(xs: number[], m = mean(xs)): number {
  if (xs.length < 2) return 0;
  let s = 0;
  for (const x of xs) s += (x - m) * (x - m);
  return Math.sqrt(s / (xs.length - 1));
}

export function zOf(series: number[], v: number): number {
  if (series.length < 8) return 0;
  const m = mean(series);
  const sd = stdev(series, m);
  if (sd < 1e-12) return 0;
  return (v - m) / sd;
}

export function combineOverall(cats: Partial<Record<CategoryId, number | null>>): number {
  let w = 0;
  let s = 0;
  for (const id of Object.keys(CAT_WEIGHTS) as CategoryId[]) {
    const v = cats[id];
    if (v == null || !Number.isFinite(v)) continue;
    const wt = CAT_WEIGHTS[id];
    s += v * wt;
    w += wt;
  }
  return w === 0 ? 0 : s / w;
}

export function regimeOf(riskOnAvg: number, riskOffAvg: number): Regime {
  const gap = riskOnAvg - riskOffAvg;
  if (gap >= 12) return "RISK-ON";
  if (gap <= -12) return "RISK-OFF";
  return "BALANCED";
}

function retAt(closes: number[], i: number, days: number): number | null {
  const j = i - days;
  if (j < 0 || closes[j] <= 0 || closes[i] <= 0) return null;
  return closes[i] / closes[j] - 1;
}

function volAt(closes: number[], i: number, days: number): number | null {
  if (i < days) return null;
  let sumsq = 0;
  let n = 0;
  for (let k = i - days + 1; k <= i; k++) {
    if (closes[k - 1] <= 0 || closes[k] <= 0) continue;
    const r = Math.log(closes[k] / closes[k - 1]);
    sumsq += r * r;
    n += 1;
  }
  if (n < 5) return null;
  return Math.sqrt(sumsq / n) * Math.sqrt(252);
}

function asofCot(points: CotPoint[], date: string): CotPoint | null {
  let last: CotPoint | null = null;
  for (const p of points) {
    if (p.date > date) break;
    last = p;
  }
  return last;
}

function pairLegs(key: string): [string, string] | null {
  if (key.length !== 6) return null;
  return [key.slice(0, 3), key.slice(3, 6)];
}

function factor(
  id: string,
  name: string,
  z: number,
  series: number[],
  v: number,
  drivers: string[],
): TrendFactor {
  const sorted = series.slice().sort((a, b) => a - b);
  return {
    id,
    name,
    z: round(z, 2),
    score: round(scoreFromZ(z), 1),
    pct: Math.round(percentileOf(sorted, v)),
    n: series.length,
    severity: severityOf(z),
    drivers,
  };
}

function round(n: number, d: number): number {
  const p = 10 ** d;
  return Math.round(n * p) / p;
}

function categoryScore(factors: TrendFactor[]): number | null {
  if (factors.length === 0) return null;
  return round(mean(factors.map((f) => f.score)), 1);
}

function buildCategory(
  id: CategoryId,
  factors: TrendFactor[],
  prev: number | null,
): TrendCategory {
  const score = categoryScore(factors);
  return {
    id,
    score,
    delta: score != null && prev != null ? round(score - prev, 1) : null,
    blurb: CAT_BLURB[id],
    factors,
  };
}

function retailPos(
  outlook: OutlookBook | null,
  key: string,
): { longPct: number; z: number; series: number[] } | null {
  if (!outlook) return null;
  const row = lookupSymbol(outlook, key);
  if (!row) return null;
  const series = historyOf(outlook.history, key).map((p) => p.longPct);
  const longPct = row.longPct;
  const z = series.length >= 8 ? zOf(series, longPct) : retailZ(longPct);
  return { longPct, z, series: series.length > 0 ? series : [longPct] };
}

function cotBias(cot: Map<string, CotSeries>, key: string, date: string): number | null {
  const direct = cot.get(key);
  if (direct) {
    const p = asofCot(direct.points, date);
    return p ? p.longPct : null;
  }
  const legs = pairLegs(key);
  if (!legs) return null;
  const [base, quote] = legs;
  const b = cot.get(base);
  const q = cot.get(quote);
  if (!b || !q) return null;
  const bp = asofCot(b.points, date);
  const qp = asofCot(q.points, date);
  if (!bp || !qp) return null;
  return 50 + (bp.longPct - qp.longPct) / 2;
}

function isRiskOn(row: { key: string; klass: TrendClass }): boolean {
  if (SAFE_FX.has(row.key)) return false;
  return RISK_ON.includes(row.klass);
}

function isRiskOff(row: { key: string; klass: TrendClass }): boolean {
  return RISK_OFF.includes(row.klass) || SAFE_FX.has(row.key);
}

export async function computeTrendMatrix(): Promise<TrendMatrix> {
  const universe = ASSETS.filter((a) => !a.extra);
  const keys = universe.map((a) => a.key);
  const [histories, cotRaw, outlook] = await Promise.all([
    fetchHistories(keys, "1y", 400),
    fetchCotHistory(Object.keys(COT_CATALOG), 60).catch(() => [] as CotSeries[]),
    fetchCommunityOutlook().catch(() => null),
  ]);
  const usd = deriveUsdSeries(cotRaw);
  const cot = new Map<string, CotSeries>();
  for (const s of cotRaw) cot.set(s.key, s);
  if (usd) cot.set("USD", usd);

  const rows: TrendRow[] = [];

  for (const asset of universe) {
    const h = histories[asset.key];
    if (!h || h.closes.length < 80) continue;
    const { closes, dates } = h;
    const n = closes.length;
    const klass = trendClassOf(asset);

    const r5: number[] = [];
    const r20: number[] = [];
    const r60: number[] = [];
    const vols: number[] = [];
    const posHist: number[] = [];

    for (let i = 0; i < n; i++) {
      const a = retAt(closes, i, 5);
      const b = retAt(closes, i, 20);
      const c = retAt(closes, i, 60);
      const v = volAt(closes, i, 21);
      if (a != null) r5.push(a);
      if (b != null) r20.push(b);
      if (c != null) r60.push(c);
      if (v != null) vols.push(v);
      const p = cotBias(cot, asset.key, dates[i]);
      if (p != null) posHist.push(p);
    }

    const last = n - 1;
    const date = dates[last];
    const cur5 = retAt(closes, last, 5);
    const cur20 = retAt(closes, last, 20);
    const cur60 = retAt(closes, last, 60);
    const curVol = volAt(closes, last, 21);
    const prev5 = retAt(closes, last - 5, 5);

    const macroFactors: TrendFactor[] = [];
    if (cur60 != null) {
      macroFactors.push(factor("trend", "Trend", zOf(r60, cur60), r60, cur60, ["60d return"]));
    }
    if (cur20 != null) {
      macroFactors.push(
        factor("momentum", "Momentum", zOf(r20, cur20), r20, cur20, ["20d return"]),
      );
    }

    const posFactors: TrendFactor[] = [];
    const retail = retailPos(outlook, asset.key);
    const curPos = retail?.longPct ?? cotBias(cot, asset.key, date);
    if (retail) {
      posFactors.push(
        factor("myfxbook", "Retail Position", retail.z, retail.series, retail.longPct, [
          "MyFXBook long %",
        ]),
      );
    } else if (curPos != null && posHist.length >= 8) {
      const z = zOf(posHist, curPos);
      posFactors.push(
        factor("cot", "COT Position", z, posHist, curPos, [
          pairLegs(asset.key) ? "leg spread" : "net long %",
        ]),
      );
    }

    const riskFactors: TrendFactor[] = [];
    if (curVol != null && vols.length >= 8) {
      const zVol = zOf(vols, curVol);
      const signed = isRiskOff({ key: asset.key, klass }) ? zVol : -zVol;
      riskFactors.push(
        factor("vol", "Vol Regime", signed, vols, curVol, ["21d realised"]),
      );
    }

    const flowFactors: TrendFactor[] = [];
    if (cur5 != null) {
      flowFactors.push(factor("impulse", "Impulse", zOf(r5, cur5), r5, cur5, ["5d return"]));
    }
    if (cur5 != null && prev5 != null) {
      const acc = cur5 - prev5;
      const accSeries: number[] = [];
      for (let i = 10; i < n; i++) {
        const a = retAt(closes, i, 5);
        const b = retAt(closes, i - 5, 5);
        if (a != null && b != null) accSeries.push(a - b);
      }
      flowFactors.push(
        factor("accel", "Acceleration", zOf(accSeries, acc), accSeries, acc, ["5d Δ"]),
      );
    }

    const lookbackStart = Math.max(60, n - 90);
    const history90: { date: string; value: number }[] = [];
    for (let i = lookbackStart; i < n; i++) {
      const t = retAt(closes, i, 60);
      const m = retAt(closes, i, 20);
      const f = retAt(closes, i, 5);
      const v = volAt(closes, i, 21);
      const p = cotBias(cot, asset.key, dates[i]);
      const macroParts: number[] = [];
      if (t != null) macroParts.push(scoreFromZ(zOf(r60, t)));
      if (m != null) macroParts.push(scoreFromZ(zOf(r20, m)));
      const macro = macroParts.length ? mean(macroParts) : null;
      const pos = retail
        ? scoreFromZ(retail.z)
        : p != null && posHist.length >= 8
          ? scoreFromZ(zOf(posHist, p))
          : null;
      const risk =
        v != null && vols.length >= 8
          ? scoreFromZ((isRiskOff({ key: asset.key, klass }) ? 1 : -1) * zOf(vols, v))
          : null;
      const flow = f != null ? scoreFromZ(zOf(r5, f)) : null;
      history90.push({
        date: dates[i],
        value: round(combineOverall({ MACRO: macro, POS: pos, RISK: risk, FLOW: flow }), 1),
      });
    }

    const overallNow = history90[history90.length - 1]?.value ?? 0;
    const overallWeek = history90[Math.max(0, history90.length - 6)]?.value ?? overallNow;
    const overallFortnight = history90[Math.max(0, history90.length - 11)]?.value ?? overallWeek;
    const vel = round(overallNow - overallWeek, 1);
    const velPrev = overallWeek - overallFortnight;
    const acc = round(vel - velPrev, 1);
    const sortedOverall = history90.map((h) => h.value).slice().sort((a, b) => a - b);
    const pct = Math.round(percentileOf(sortedOverall, overallNow));

    const spark30 = history90.slice(-30).map((h) => h.value);

    const cats: TrendCategory[] = [
      buildCategory("MACRO", macroFactors, null),
      buildCategory("POS", posFactors, null),
      buildCategory("RISK", riskFactors, null),
      buildCategory("FLOW", flowFactors, null),
    ];
    if (history90.length > 6) {
      const then = history90[history90.length - 6].value;
      for (const c of cats) {
        if (c.score != null) c.delta = round((overallNow - then) * CAT_WEIGHTS[c.id], 1);
      }
    }

    rows.push({
      key: asset.key,
      label: asset.key,
      name: displayName(asset),
      klass,
      overall: round(overallNow, 1),
      verdict: verdictOf(overallNow),
      spark30,
      history90,
      vel,
      acc,
      pct,
      categories: cats,
    });
  }

  rows.sort((a, b) => b.overall - a.overall);

  const classChips: ClassChip[] = CLASS_ORDER.map((klass) => {
    const g = rows.filter((r) => r.klass === klass);
    return {
      klass,
      avg: g.length ? round(mean(g.map((r) => r.overall)), 1) : 0,
      up: g.filter((r) => r.overall > 20).length,
      down: g.filter((r) => r.overall < -20).length,
      total: g.length,
    };
  }).filter((c) => c.total > 0);

  const on = rows.filter(isRiskOn);
  const off = rows.filter(isRiskOff);
  const riskOnAvg = on.length ? round(mean(on.map((r) => r.overall)), 1) : 0;
  const riskOffAvg = off.length ? round(mean(off.map((r) => r.overall)), 1) : 0;

  const asOf = rows.reduce((d, r) => {
    const last = r.history90[r.history90.length - 1]?.date;
    return last && last > d ? last : d;
  }, "");

  return {
    asOf,
    regime: regimeOf(riskOnAvg, riskOffAvg),
    riskOnAvg,
    riskOnN: on.length,
    riskOffAvg,
    riskOffN: off.length,
    classes: classChips,
    topBull: rows.slice(0, 3).map((r) => ({
      key: r.key,
      overall: r.overall,
      vel: r.vel,
      verdict: r.verdict,
    })),
    topBear: [...rows]
      .sort((a, b) => a.overall - b.overall)
      .slice(0, 3)
      .map((r) => ({ key: r.key, overall: r.overall, vel: r.vel, verdict: r.verdict })),
    rows,
  };
}
