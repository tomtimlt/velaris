import { describe, expect, it } from "vitest";
import { biasPrompt, blendScores, buildBias, BIAS_WEIGHTS, type BiasInputs } from "./bias";
import type { TrendMatrix, TrendRow } from "./trend";
import type { CotOverview } from "./cotOverview";

function cat(id: TrendRow["categories"][number]["id"], score: number | null): TrendRow["categories"][number] {
  return { id, score, delta: null, blurb: "", factors: [] };
}

function row(partial: Partial<TrendRow> & { key: string }): TrendRow {
  return {
    label: partial.key,
    name: partial.key,
    klass: "FX",
    overall: 0,
    verdict: "NEUTRAL",
    spark30: [],
    history90: [],
    vel: 0,
    acc: 0,
    pct: 50,
    categories: [cat("MACRO", null), cat("POS", null), cat("RISK", null), cat("FLOW", null)],
    ...partial,
  };
}

const emptyCot: CotOverview = { reportDate: "2026-09-01", years: 5, classes: [], rows: [] };

function board(rows: TrendRow[], extra: Partial<BiasInputs> = {}, now = new Date("2026-09-02T12:00:00Z")) {
  const trend: TrendMatrix = {
    asOf: "2026-09-01",
    regime: "BALANCED",
    riskOnAvg: 0,
    riskOnN: 0,
    riskOffAvg: 0,
    riskOffN: 0,
    classes: [],
    topBull: [],
    topBear: [],
    rows,
  };
  return buildBias({ trend, cot: emptyCot, risk: null, calendar: [], ...extra }, now);
}

describe("blendScores", () => {
  it("renormalises when POSITIONING is missing", () => {
    const { score, used } = blendScores({
      TREND: 100,
      POSITIONING: null,
      RISK: 0,
      CALENDAR: 0,
      SEASONAL: 0,
    });
    const rest = BIAS_WEIGHTS.TREND + BIAS_WEIGHTS.RISK + BIAS_WEIGHTS.CALENDAR + BIAS_WEIGHTS.SEASONAL;
    expect(used.POSITIONING).toBe(0);
    expect(used.TREND).toBeCloseTo(BIAS_WEIGHTS.TREND / rest, 8);
    expect(score).toBeCloseTo((100 * BIAS_WEIGHTS.TREND) / rest, 8);
  });
});

describe("buildBias", () => {
  it("scores 0 with confidence 0 when nothing contributes, not NaN", () => {
    const b = board([row({ key: "SOL" })]);
    expect(b.rows).toHaveLength(1);
    expect(b.rows[0].score).toBe(0);
    expect(b.rows[0].confidence).toBe(0);
    expect(Number.isFinite(b.rows[0].score)).toBe(true);
    expect(Number.isFinite(b.rows[0].confidence)).toBe(true);
    expect(b.rows[0].missing).toEqual(["TREND", "POSITIONING", "RISK", "CALENDAR", "SEASONAL"]);
  });

  it("redistributes weight when POSITIONING is missing", () => {
    const b = board([
      row({
        key: "EURUSD",
        overall: 40,
        history90: Array.from({ length: 10 }, (_, i) => ({ date: `2026-08-${String(i + 1).padStart(2, "0")}`, value: 40 })),
        pct: 50,
        categories: [cat("MACRO", 40), cat("POS", null), cat("RISK", null), cat("FLOW", null)],
      }),
    ]);
    const pos = b.rows[0].contributions.find((c) => c.id === "POSITIONING")!;
    const trend = b.rows[0].contributions.find((c) => c.id === "TREND")!;
    expect(pos.weight).toBe(0);
    expect(b.rows[0].missing).toContain("POSITIONING");
    expect(trend.weight).toBeGreaterThan(BIAS_WEIGHTS.TREND);
  });

  it("drops confidence when contributions contradict", () => {
    const aligned = board([
      row({
        key: "SPX",
        overall: 80,
        klass: "INDEX",
        pct: 90,
        history90: Array.from({ length: 10 }, (_, i) => ({ date: `2026-08-${String(i + 1).padStart(2, "0")}`, value: 80 })),
        categories: [cat("MACRO", 80), cat("POS", 80), cat("RISK", null), cat("FLOW", null)],
      }),
    ]);
    const split = board([
      row({
        key: "SPX",
        overall: 80,
        klass: "INDEX",
        pct: 10,
        history90: Array.from({ length: 10 }, (_, i) => ({ date: `2026-08-${String(i + 1).padStart(2, "0")}`, value: 80 })),
        categories: [cat("MACRO", 80), cat("POS", -80), cat("RISK", null), cat("FLOW", null)],
      }),
    ]);
    expect(split.rows[0].confidence).toBeLessThan(aligned.rows[0].confidence);
  });
});

describe("biasPrompt", () => {
  it("is a pure description of the scorecard and names missing inputs", () => {
    const b = board([row({ key: "DOGE" })]);
    const text = biasPrompt(b.rows[0], b.asOf);
    expect(text).toContain("DOGE");
    expect(text).toContain("Introduce no fact");
    expect(text).toContain("120 words");
    expect(text).toContain("Unavailable: TREND, POSITIONING, RISK, CALENDAR, SEASONAL");
    expect(text).not.toMatch(/<[^>]+>/);
  });
});
