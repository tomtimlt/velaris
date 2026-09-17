import { describe, expect, it } from "vitest";
import {
  aggregateOhlc,
  chartRefreshMs,
  sanitizeTimeframe,
  TIMEFRAMES,
} from "./timeframes";
import type { Ohlc } from "./providers";

function makeOhlc(n: number): Ohlc {
  return {
    symbol: "X",
    dates: Array.from(
      { length: n },
      (_, i) => `2026-01-${String(i + 1).padStart(2, "0")}`
    ),
    opens: Array.from({ length: n }, (_, i) => i + 1),
    highs: Array.from({ length: n }, (_, i) => i + 2),
    lows: Array.from({ length: n }, (_, i) => i),
    closes: Array.from({ length: n }, (_, i) => i + 1.5),
    volumes: Array.from({ length: n }, (_, i) => i + 1),
  };
}

describe("aggregateOhlc", () => {
  it("returns the input unchanged when factor is 1", () => {
    const o = makeOhlc(4);
    expect(aggregateOhlc(o, 1)).toBe(o);
  });

  it("rolls 8 bars into 2 bars with factor 4", () => {
    const o = makeOhlc(8);
    const a = aggregateOhlc(o, 4);
    expect(a.dates).toEqual(["2026-01-04", "2026-01-08"]);
    expect(a.opens).toEqual([1, 5]);
    expect(a.closes).toEqual([4.5, 8.5]);
    expect(a.highs).toEqual([5, 9]);
    expect(a.lows).toEqual([0, 4]);
    expect(a.volumes).toEqual([10, 26]);
  });

  it("keeps a partial trailing bucket", () => {
    const o = makeOhlc(7);
    const a = aggregateOhlc(o, 4);
    expect(a.dates).toEqual(["2026-01-04", "2026-01-07"]);
    expect(a.opens).toEqual([1, 5]);
    expect(a.closes).toEqual([4.5, 7.5]);
    expect(a.highs).toEqual([5, 8]);
    expect(a.lows).toEqual([0, 4]);
    expect(a.volumes).toEqual([10, 18]);
  });
});

describe("TIMEFRAMES", () => {
  it("does not offer 1m", () => {
    expect(TIMEFRAMES).not.toContain("1m");
  });
});

describe("sanitizeTimeframe", () => {
  it("maps 1m onto 5m", () => {
    expect(sanitizeTimeframe("1m")).toBe("5m");
  });

  it("keeps a supported timeframe", () => {
    expect(sanitizeTimeframe("1D")).toBe("1D");
    expect(sanitizeTimeframe("15m")).toBe("15m");
  });

  it("falls back to 1D for unknown values", () => {
    expect(sanitizeTimeframe("tick")).toBe("1D");
  });
});

describe("chartRefreshMs", () => {
  it("polls intraday faster than daily", () => {
    expect(chartRefreshMs("5m")).toBe(20_000);
    expect(chartRefreshMs("1D")).toBe(30_000);
  });
});
