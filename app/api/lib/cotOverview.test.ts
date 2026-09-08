import { describe, expect, it } from "vitest";
import {
  biasLabelOf,
  expandingPercentile,
  extremeOf,
  flowOf,
  oiTrendOf,
  percentileOf,
  riskOf,
} from "./cotOverview";

describe("percentileOf", () => {
  it("returns 50 on an empty sample", () => {
    expect(percentileOf(10, [])).toBe(50);
  });

  it("does not pin the unique maximum at 100", () => {
    // (3 + 0.5) / 4 * 100 = 87.5 → 88
    expect(percentileOf(10, [1, 2, 3, 10])).toBe(88);
  });

  it("ranks a unique floor below 100/n so CRWD SHORT is reachable", () => {
    // 0.5 / 4 * 100 = 12.5 → 13
    expect(percentileOf(1, [1, 2, 3, 4])).toBe(13);
  });

  it("makes CRWD SHORT reachable at the 8-week floor", () => {
    const sample = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(percentileOf(1, sample)).toBe(6);
    expect(extremeOf(percentileOf(1, sample))).toBe("CRWD SHORT");
  });

  it("does not pin the unique max of an 8-week window at 100", () => {
    const sample = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(percentileOf(8, sample)).toBe(94);
    expect(percentileOf(8, sample)).toBeLessThan(100);
  });
});

describe("expandingPercentile", () => {
  it("emits null until the sample has 8 observations", () => {
    expect(expandingPercentile(10, [10])).toBeNull();
    expect(expandingPercentile(10, [1, 2, 3, 4, 5, 6, 7])).toBeNull();
    expect(expandingPercentile(8, [1, 2, 3, 4, 5, 6, 7, 8])).not.toBeNull();
  });

  it("does not start a history series at 100", () => {
    const prefix = [40, 42, 45, 48, 50, 52, 55, 60];
    expect(expandingPercentile(60, prefix)).toBeLessThan(100);
  });
});

describe("extremeOf", () => {
  it("maps the documented percentile bands", () => {
    expect(extremeOf(95)).toBe("CRWD LONG");
    expect(extremeOf(80)).toBe("ELEV LONG");
    expect(extremeOf(50)).toBe("NEUTRAL");
    expect(extremeOf(20)).toBe("ELEV SHORT");
    expect(extremeOf(5)).toBe("CRWD SHORT");
  });
});

describe("flowOf", () => {
  it("picks the larger leg when both move", () => {
    expect(flowOf(5000, 200)).toBe("Long Build");
    expect(flowOf(-5000, 200)).toBe("Long Liq");
    expect(flowOf(200, 5000)).toBe("Short Build");
    expect(flowOf(200, -5000)).toBe("Short Cover");
  });

  it("ignores noise below the contract floor", () => {
    expect(flowOf(10, -8)).toBe("Unchanged");
  });
});

describe("biasLabelOf", () => {
  it("uses signed thresholds around 0.15 / 0.50", () => {
    expect(biasLabelOf(0.68)).toBe("STRONGLY BULLISH");
    expect(biasLabelOf(0.2)).toBe("BULLISH");
    expect(biasLabelOf(0)).toBe("NEUTRAL");
    expect(biasLabelOf(-0.2)).toBe("BEARISH");
    expect(biasLabelOf(-0.7)).toBe("STRONGLY BEARISH");
  });
});

describe("riskOf", () => {
  it("flags a class as elevated when extremes coincide with a strong bias", () => {
    expect(riskOf(0.5, 70, 0.6)).toBe("ELEVATED");
  });

  it("stays low when positions are dispersed", () => {
    expect(riskOf(0, 20, 0.05)).toBe("LOW");
  });
});

describe("oiTrendOf", () => {
  it("uses a 1.5% band around unchanged", () => {
    expect(oiTrendOf(2)).toBe("EXPANDING");
    expect(oiTrendOf(0.1)).toBe("STABLE");
    expect(oiTrendOf(-3)).toBe("CONTRACTING");
  });
});
