/**
 * Market risk sentiment 0–100 (risk-on). Shared by the overview tape and
 * the AI Bias board so the composite is not computed twice.
 */
import { fetchFxTimeSeries, fetchYahooQuotes, type G10Currency } from "./providers";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export type RiskComponent = {
  name: string;
  score: number;
  detail: string;
};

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
