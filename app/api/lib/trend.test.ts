import { describe, expect, it } from "vitest";
import {
  combineOverall,
  regimeOf,
  scoreFromZ,
  severityOf,
  trendClassOf,
  verdictOf,
  zOf,
} from "./trend";
import type { Asset } from "./assets";

describe("verdictOf", () => {
  it("maps the five-rung scale on absolute score", () => {
    expect(verdictOf(0)).toBe("NEUTRAL");
    expect(verdictOf(19)).toBe("NEUTRAL");
    expect(verdictOf(-19)).toBe("NEUTRAL");
    expect(verdictOf(20)).toBe("MILD");
    expect(verdictOf(-39)).toBe("MILD");
    expect(verdictOf(40)).toBe("MODERATE");
    expect(verdictOf(60)).toBe("STRONG");
    expect(verdictOf(-80)).toBe("EXTREME");
    expect(verdictOf(100)).toBe("EXTREME");
  });
});

describe("severityOf", () => {
  it("is unsigned intensity of the z-score", () => {
    expect(severityOf(0.2)).toBe("NOMINAL");
    expect(severityOf(-1.1)).toBe("ELEVATED");
    expect(severityOf(1.6)).toBe("MEDIUM");
    expect(severityOf(-2.1)).toBe("HIGH");
    expect(severityOf(3)).toBe("CRITICAL");
  });
});

describe("scoreFromZ", () => {
  it("is odd, bounded, and leaves typical z inside ±80", () => {
    expect(scoreFromZ(0)).toBe(0);
    expect(scoreFromZ(1)).toBe(-scoreFromZ(-1));
    expect(Math.abs(scoreFromZ(1))).toBeLessThan(80);
    expect(Math.abs(scoreFromZ(8))).toBeGreaterThan(99);
  });
});

describe("combineOverall", () => {
  it("renormalises weights when a category is N/A", () => {
    const full = combineOverall({ MACRO: 40, POS: 40, RISK: 40, FLOW: 40 });
    const noPos = combineOverall({ MACRO: 40, POS: null, RISK: 40, FLOW: 40 });
    expect(full).toBeCloseTo(40, 6);
    expect(noPos).toBeCloseTo(40, 6);
  });

  it("does not treat a missing POS as a zero drag", () => {
    const dragged = combineOverall({ MACRO: 80, POS: 0, RISK: 80, FLOW: 80 });
    const skipped = combineOverall({ MACRO: 80, POS: null, RISK: 80, FLOW: 80 });
    expect(skipped).toBeGreaterThan(dragged);
  });
});

describe("regimeOf", () => {
  it("is RISK-ON when the risk basket leads by 12+", () => {
    expect(regimeOf(20, 0)).toBe("RISK-ON");
    expect(regimeOf(0, 20)).toBe("RISK-OFF");
    expect(regimeOf(8, 5)).toBe("BALANCED");
  });
});

describe("zOf", () => {
  it("returns ~0 for the mean and >0 for a high outlier", () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(Math.abs(zOf(xs, 5.5))).toBeLessThan(0.2);
    expect(zOf(xs, 10)).toBeGreaterThan(1);
  });
});

describe("trendClassOf", () => {
  const asset = (key: string, klass: Asset["klass"]): Asset => ({
    key,
    label: key,
    symbol: key,
    klass,
  });
  it("splits metals from energy inside commodities", () => {
    expect(trendClassOf(asset("GOLD", "commodities"))).toBe("METALS");
    expect(trendClassOf(asset("WTI", "commodities"))).toBe("COMMODITY");
    expect(trendClassOf(asset("SPX", "equities"))).toBe("INDEX");
    expect(trendClassOf(asset("EURUSD", "forex"))).toBe("FX");
  });
});
