/**
 * Market risk sentiment 0–100 (risk-on). Shared by the overview tape and
 * the AI Bias board so the composite is not computed twice.
 *
 * Primary: CNN Fear & Greed Index, the same feed as
 * https://edition.cnn.com/markets/fear-and-greed. Fallback: Yahoo composite,
 * then the FX risk-on vs safe-haven basket.
 */
import { fetchJson } from "./http";
import { fetchFxTimeSeries, fetchYahooQuotes, type G10Currency } from "./providers";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export type RiskComponent = {
  name: string;
  score: number;
  detail: string;
};

export type RiskMethod = "cnn" | "composite" | "fx-basket";

export type RiskSnapshot = {
  score: number;
  rating: string;
  components: RiskComponent[];
  spark: { date: string; value: number }[];
  method: RiskMethod;
};

/** CNN's five-zone labels, matching edition.cnn.com/markets/fear-and-greed. */
export function ratingFromScore(score: number): string {
  if (score <= 24) return "extreme fear";
  if (score <= 44) return "fear";
  if (score <= 55) return "neutral";
  if (score <= 75) return "greed";
  return "extreme greed";
}

const CNN_URL = "https://production.dataviz.cnn.io/index/fearandgreed/graphdata";

const CNN_INDICATORS: { key: string; name: string }[] = [
  { key: "market_momentum_sp500", name: "Market momentum" },
  { key: "stock_price_strength", name: "Stock price strength" },
  { key: "stock_price_breadth", name: "Stock price breadth" },
  { key: "put_call_options", name: "Put and call options" },
  { key: "junk_bond_demand", name: "Junk bond demand" },
  { key: "market_volatility_vix", name: "Market volatility" },
  { key: "safe_haven_demand", name: "Safe haven demand" },
];

type CnnPoint = { x?: number; y?: number; rating?: string };

type CnnSeries = {
  score?: number;
  rating?: string;
  timestamp?: string | number;
  data?: CnnPoint[];
};

type CnnPayload = {
  fear_and_greed?: {
    score?: number;
    rating?: string;
    timestamp?: string;
    previous_close?: number;
  };
  fear_and_greed_historical?: CnnSeries;
} & Record<string, CnnSeries | undefined>;

function roundScore(n: number): number {
  return Math.round(n);
}

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function asRating(raw: string | undefined, score: number): string {
  const cleaned = (raw ?? "").trim().toLowerCase().replace(/_/g, " ");
  return cleaned || ratingFromScore(score);
}

function seriesScore(raw: CnnSeries | undefined): number | null {
  if (!raw || typeof raw.score !== "number" || !Number.isFinite(raw.score)) return null;
  return raw.score;
}

/** Pure parser — unit-tested against a fixture, no network. */
export function parseCnnFearGreed(raw: CnnPayload): Omit<RiskSnapshot, "method"> {
  const head = raw.fear_and_greed;
  if (!head || typeof head.score !== "number" || !Number.isFinite(head.score)) {
    throw new Error("CNN Fear & Greed: missing score");
  }

  const score = roundScore(head.score);
  const rating = asRating(head.rating, score);

  const components: RiskComponent[] = [];
  for (const ind of CNN_INDICATORS) {
    const s = seriesScore(raw[ind.key] as CnnSeries | undefined);
    if (s == null) continue;
    const rounded = roundScore(s);
    components.push({
      name: ind.name,
      score: rounded,
      detail: asRating((raw[ind.key] as CnnSeries | undefined)?.rating, rounded),
    });
  }
  if (components.length === 0) throw new Error("CNN Fear & Greed: no indicators");

  const hist = [...(raw.fear_and_greed_historical?.data ?? [])]
    .filter((p): p is CnnPoint & { x: number; y: number } => typeof p.x === "number" && typeof p.y === "number")
    .sort((a, b) => a.x - b.x);

  const spark: { date: string; value: number }[] = [];
  for (const p of hist) {
    const date = isoDate(p.x);
    const value = roundScore(p.y);
    const last = spark[spark.length - 1];
    if (last && last.date === date) last.value = value;
    else spark.push({ date, value });
  }

  return { score, rating, components, spark: spark.slice(-30) };
}

async function riskFromCnn(): Promise<Omit<RiskSnapshot, "method">> {
  const raw = await fetchJson<CnnPayload>(CNN_URL, {
    timeoutMs: 12000,
    headers: {
      Origin: "https://edition.cnn.com",
      Referer: "https://edition.cnn.com/markets/fear-and-greed",
    },
  });
  return parseCnnFearGreed(raw);
}

export async function riskFromYahoo(): Promise<{ score: number; components: RiskComponent[] }> {
  const q = await fetchYahooQuotes(["^GSPC", "^VIX", "DX-Y.NYB", "JPY=X", "GC=F"]);
  const spx = q["^GSPC"];
  const vix = q["^VIX"];
  const dxy = q["DX-Y.NYB"];
  const jpy = q["JPY=X"];
  const gold = q["GC=F"];
  if (!spx || !vix) throw new Error("Yahoo core symbols unavailable");

  const components: RiskComponent[] = [];
  const w: { score: number; weight: number }[] = [];

  const spxScore = clamp01((spx.changePct + 2) / 4) * 100;
  components.push({
    name: "S&P 500 momentum",
    score: Math.round(spxScore),
    detail: `${spx.changePct >= 0 ? "+" : ""}${spx.changePct.toFixed(2)}% 1d`,
  });
  w.push({ score: spxScore, weight: 0.3 });

  const vixLevelScore = clamp01((35 - vix.price) / 25) * 100;
  components.push({
    name: "VIX level",
    score: Math.round(vixLevelScore),
    detail: vix.price.toFixed(1),
  });
  w.push({ score: vixLevelScore, weight: 0.25 });

  const vixChgScore = clamp01((10 - vix.changePct) / 20) * 100;
  components.push({
    name: "VIX change",
    score: Math.round(vixChgScore),
    detail: `${vix.changePct >= 0 ? "+" : ""}${vix.changePct.toFixed(1)}% 1d`,
  });
  w.push({ score: vixChgScore, weight: 0.15 });

  if (dxy) {
    const s = clamp01((1 - dxy.changePct) / 2) * 100;
    components.push({
      name: "Dollar (DXY)",
      score: Math.round(s),
      detail: `${dxy.changePct >= 0 ? "+" : ""}${dxy.changePct.toFixed(2)}% 1d`,
    });
    w.push({ score: s, weight: 0.1 });
  }
  if (jpy) {
    const s = clamp01((jpy.changePct + 1) / 2) * 100;
    components.push({
      name: "Yen demand",
      score: Math.round(s),
      detail: `${jpy.changePct >= 0 ? "+" : ""}${jpy.changePct.toFixed(2)}% 1d`,
    });
    w.push({ score: s, weight: 0.1 });
  }
  if (gold) {
    const s = clamp01((1.5 - gold.changePct) / 3) * 100;
    components.push({
      name: "Gold demand",
      score: Math.round(s),
      detail: `${gold.changePct >= 0 ? "+" : ""}${gold.changePct.toFixed(2)}% 1d`,
    });
    w.push({ score: s, weight: 0.1 });
  }

  const totalW = w.reduce((a, x) => a + x.weight, 0);
  const score = Math.round(w.reduce((a, x) => a + x.score * x.weight, 0) / totalW);
  return { score, components };
}

/** FX-only fallback: risk-on (AUD/NZD/CAD) vs safe (JPY/CHF/USD) 1d moves. */
export async function riskFromFx(): Promise<{ score: number; components: RiskComponent[] }> {
  const { dates, rates } = await fetchFxTimeSeries(5);
  if (dates.length < 2) throw new Error("Frankfurter: insufficient history");
  const d1 = dates[dates.length - 1];
  const d0 = dates[dates.length - 2];
  const chg = (c: G10Currency) => -((rates[d1][c] / rates[d0][c] - 1) * 100);
  const riskOn = (chg("AUD") + chg("NZD") + chg("CAD")) / 3;
  const safe = (chg("JPY") + chg("CHF") + chg("USD")) / 3;
  const spread = riskOn - safe;
  const score = Math.round(clamp01((spread + 1.5) / 3) * 100);
  return {
    score,
    components: [
      { name: "Risk FX basket", score, detail: `spread ${spread >= 0 ? "+" : ""}${spread.toFixed(2)}%` },
    ],
  };
}

/** 30d sparkline from the FX basket method (always available, consistent). */
export async function riskSparkline(): Promise<{ date: string; value: number }[]> {
  const { dates, rates } = await fetchFxTimeSeries(45);
  const pts: { date: string; value: number }[] = [];
  for (let i = 1; i < dates.length; i++) {
    const d1 = dates[i];
    const d0 = dates[i - 1];
    const chg = (c: G10Currency) => -((rates[d1][c] / rates[d0][c] - 1) * 100);
    const riskOn = (chg("AUD") + chg("NZD") + chg("CAD")) / 3;
    const safe = (chg("JPY") + chg("CHF") + chg("USD")) / 3;
    pts.push({
      date: d1,
      value: Math.round(clamp01((riskOn - safe + 1.5) / 3) * 100),
    });
  }
  return pts.slice(-30);
}

/** CNN first; Yahoo composite then FX basket if the dataviz feed is down. */
export async function loadRiskSentiment(): Promise<RiskSnapshot> {
  try {
    const cnn = await riskFromCnn();
    return { ...cnn, method: "cnn" };
  } catch {
    try {
      const yahoo = await riskFromYahoo();
      return {
        score: yahoo.score,
        rating: ratingFromScore(yahoo.score),
        components: yahoo.components,
        spark: await riskSparkline(),
        method: "composite",
      };
    } catch {
      const fx = await riskFromFx();
      return {
        score: fx.score,
        rating: ratingFromScore(fx.score),
        components: fx.components,
        spark: await riskSparkline(),
        method: "fx-basket",
      };
    }
  }
}
