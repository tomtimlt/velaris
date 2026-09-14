/**
 * Deterministic AI Bias board.
 *
 * Five contributions blended with the same weight-redistribution rule as
 * `combineOverall` in trend.ts: missing inputs drop out and the rest are
 * renormalised, so a crypto row without COT is not silently pulled toward
 * zero by a phantom 0.25 positioning weight.
 */
import type { TrendMatrix, TrendRow } from "./trend";
import type { CotOverview, CotRow } from "./cotOverview";
import type { CalendarEvent } from "./calendar";

export const BIAS_WEIGHTS = {
  TREND: 0.35,
  POSITIONING: 0.25,
  RISK: 0.15,
  CALENDAR: 0.15,
  SEASONAL: 0.1,
} as const;

export type BiasKind = keyof typeof BIAS_WEIGHTS;

export type BiasContribution = {
  id: BiasKind;
  score: number | null;
  /** Post-redistribution weight; 0 when the input is missing. */
  weight: number;
  sign: -1 | 0 | 1;
  evidence: string;
};

export type BiasRow = {
  key: string;
  label: string;
  klass: string;
  score: number;
  confidence: number;
  missing: BiasKind[];
  contributions: BiasContribution[];
};

export type BiasBoard = {
  asOf: string;
  rows: BiasRow[];
};

export type BiasRisk = {
  score: number;
  method: string;
  components: { name: string; score: number; detail: string }[];
};

export type BiasInputs = {
  trend: TrendMatrix;
  cot: CotOverview;
  risk: BiasRisk | null;
  calendar: CalendarEvent[];
};

const KINDS = Object.keys(BIAS_WEIGHTS) as BiasKind[];

function round(n: number, d = 1): number {
  const p = 10 ** d;
  return Math.round(n * p) / p;
}

function clamp(n: number, lo = -100, hi = 100): number {
  return Math.min(hi, Math.max(lo, n));
}

function signOf(v: number): -1 | 0 | 1 {
  if (v > 0) return 1;
  if (v < 0) return -1;
  return 0;
}

function signed(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
}

/**
 * Weighted average of present contributions. Returned `used` weights already
 * sum to 1 (or all 0 when nothing is present).
 */
export function blendScores(
  values: Partial<Record<BiasKind, number | null>>,
): { score: number; used: Record<BiasKind, number> } {
  let w = 0;
  let s = 0;
  const used = {} as Record<BiasKind, number>;
  for (const id of KINDS) {
    const v = values[id];
    if (v == null || !Number.isFinite(v)) {
      used[id] = 0;
      continue;
    }
    const wt = BIAS_WEIGHTS[id];
    s += v * wt;
    w += wt;
    used[id] = wt;
  }
  if (w === 0) return { score: 0, used };
  for (const id of KINDS) used[id] = used[id] / w;
  return { score: s / w, used };
}

function coverageOf(used: Record<BiasKind, number>): number {
  // Original mass that survived, before renormalisation.
  let present = 0;
  for (const id of KINDS) {
    if (used[id] > 0) present += BIAS_WEIGHTS[id];
  }
  return present;
}

function agreementOf(scores: number[]): number {
  if (scores.length === 0) return 0;
  if (scores.length === 1) return 1;
  let bull = 0;
  let bear = 0;
  for (const s of scores) {
    if (s > 0) bull += s;
    else if (s < 0) bear += -s;
  }
  const tot = bull + bear;
  if (tot === 0) return 1;
  return Math.abs(bull - bear) / tot;
}

function cotByKey(cot: CotOverview): Map<string, CotRow> {
  return new Map(cot.rows.map((r) => [r.key, r]));
}

function positioningOf(row: TrendRow, cot: Map<string, CotRow>): { score: number; evidence: string } | null {
  const pos = row.categories.find((c) => c.id === "POS")?.score;
  if (pos != null && Number.isFinite(pos)) {
    return { score: pos, evidence: `Trend positioning ${signed(pos)}` };
  }
  const direct = cot.get(row.key);
  if (direct) {
    return {
      score: clamp(direct.netBias * 100),
      evidence: `COT net-long ${direct.netLong.toFixed(0)} (p${direct.percentile})`,
    };
  }
  if (row.key.length === 6) {
    const base = cot.get(row.key.slice(0, 3));
    const quote = cot.get(row.key.slice(3, 6));
    if (base && quote) {
      const spread = ((base.netBias - quote.netBias) / 2) * 100;
      return {
        score: clamp(spread),
        evidence: `${row.key.slice(0, 3)} vs ${row.key.slice(3, 6)} COT spread`,
      };
    }
  }
  return null;
}

function riskOffAsset(key: string, klass: string): boolean {
  if (key === "GOLD" || key === "USDCHF" || key === "USDJPY") return true;
  if (klass === "FX" && (key.includes("JPY") || key.includes("CHF"))) return true;
  return false;
}

function riskOf(row: TrendRow, risk: BiasRisk | null): { score: number; evidence: string } | null {
  if (!risk) return null;
  const signedRisk = (risk.score - 50) * 2;
  const score = riskOffAsset(row.key, row.klass) ? -signedRisk : signedRisk;
  return {
    score: clamp(score),
    evidence: `Risk sentiment ${risk.score} (${risk.method})`,
  };
}

function currenciesOf(row: TrendRow): string[] {
  if (row.klass === "FX" && row.key.length === 6) return [row.key.slice(0, 3), row.key.slice(3, 6)];
  if (row.key === "CAC") return ["EUR"];
  return ["USD"];
}

function calendarOf(
  row: TrendRow,
  events: CalendarEvent[],
  now: Date,
): { score: number; evidence: string } | null {
  const ccys = new Set(currenciesOf(row));
  const t0 = now.getTime() - 2 * 86400_000;
  const t1 = now.getTime() + 5 * 86400_000;
  const hits = events.filter((e) => {
    if (e.impact !== "High") return false;
    if (!ccys.has(e.country)) return false;
    const t = new Date(e.date).getTime();
    return Number.isFinite(t) && t >= t0 && t <= t1;
  });
  const printed = hits.filter((e) => e.surprise != null);
  if (printed.length === 0) return null;
  const avg = printed.reduce((a, e) => a + (e.surprise as number), 0) / printed.length;
  const names = printed
    .slice(0, 2)
    .map((e) => e.title)
    .join("; ");
  return {
    score: clamp(avg * 40),
    evidence: `${printed.length} high-impact print${printed.length === 1 ? "" : "s"} (${names})`,
  };
}

function seasonalOf(row: TrendRow): { score: number; evidence: string } | null {
  if (row.history90.length < 8) return null;
  return {
    score: clamp((row.pct - 50) * 2),
    evidence: `90d score at the ${row.pct}th percentile`,
  };
}

function rowOf(row: TrendRow, cot: Map<string, CotRow>, risk: BiasRisk | null, calendar: CalendarEvent[], now: Date): BiasRow {
  const hasTrend = row.categories.some((c) => c.score != null) || row.history90.length > 0;
  const trend = hasTrend
    ? { score: row.overall, evidence: `Trend overall ${signed(row.overall)} (${row.verdict})` }
    : null;
  const pos = positioningOf(row, cot);
  const rsk = riskOf(row, risk);
  const cal = calendarOf(row, calendar, now);
  const sea = seasonalOf(row);

  const raw: Partial<Record<BiasKind, number | null>> = {
    TREND: trend?.score ?? null,
    POSITIONING: pos?.score ?? null,
    RISK: rsk?.score ?? null,
    CALENDAR: cal?.score ?? null,
    SEASONAL: sea?.score ?? null,
  };
  const evidence: Record<BiasKind, string> = {
    TREND: trend?.evidence ?? "No trend reading",
    POSITIONING: pos?.evidence ?? "No positioning coverage",
    RISK: rsk?.evidence ?? "Risk sentiment unavailable",
    CALENDAR: cal?.evidence ?? "No high-impact print this week",
    SEASONAL: sea?.evidence ?? "Insufficient history for a seasonal reading",
  };

  const { score, used } = blendScores(raw);
  const present = KINDS.filter((id) => used[id] > 0).map((id) => raw[id] as number);
  const missing = KINDS.filter((id) => used[id] === 0);
  const conf = missing.length === KINDS.length ? 0 : coverageOf(used) * agreementOf(present);

  return {
    key: row.key,
    label: row.name || row.label,
    klass: row.klass,
    score: round(Number.isFinite(score) ? score : 0),
    confidence: round((Number.isFinite(conf) ? conf : 0) * 100, 0),
    missing,
    contributions: KINDS.map((id) => ({
      id,
      score: raw[id] ?? null,
      weight: round(used[id], 3),
      sign: raw[id] == null ? 0 : signOf(raw[id] as number),
      evidence: evidence[id],
    })),
  };
}

export function buildBias(inputs: BiasInputs, now: Date): BiasBoard {
  const cot = cotByKey(inputs.cot);
  const rows = inputs.trend.rows.map((r) => rowOf(r, cot, inputs.risk, inputs.calendar, now));
  rows.sort((a, b) => b.score - a.score);
  return { asOf: inputs.trend.asOf || now.toISOString().slice(0, 10), rows };
}

/** Instruction block for the optional local narrator. Numbers stay on the board. */
export function biasPrompt(row: BiasRow, asOf: string): string {
  const lines = [
    "You describe an existing directional scorecard. Introduce no fact that is not in the detail below. Do not invent levels, events, or prices. Cap the reply at 120 words. All displayed numbers on the page come from this scorecard — do not replace them.",
    `As of ${asOf}.`,
    `Asset ${row.key} (${row.label}, ${row.klass}): score ${signed(row.score)}, confidence ${row.confidence}%.`,
  ];
  for (const c of row.contributions) {
    if (c.score == null) {
      lines.push(`${c.id} missing (weight 0): ${c.evidence}`);
    } else {
      lines.push(`${c.id} ${signed(c.score)} weight ${c.weight.toFixed(2)}: ${c.evidence}`);
    }
  }
  if (row.missing.length) lines.push(`Unavailable: ${row.missing.join(", ")}.`);
  return lines.join("\n");
}
