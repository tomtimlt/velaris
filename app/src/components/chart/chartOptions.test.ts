import { describe, expect, it } from "vitest";
import {
  effectiveType,
  priceSeriesOptions,
  toSeriesArrays,
  volumeSeriesOptions,
} from "./chartOptions";
import { barTimestamp } from "./barTime";
import { defaultChartState } from "./types";
import type { Bars } from "./types";

function bars(): Bars {
  return {
    dates: ["2026-09-15", "2026-09-16"],
    opens: [1, 1],
    highs: [1, 1],
    lows: [1, 1],
    closes: [1, 1],
    volumes: [1, 1],
    candles: true,
    volume: true,
    tz: "UTC",
    priceHint: 5,
    source: "test",
  };
}

describe("chart candle options", () => {
  it("does not group candles so a 1D bar stays a 1D bar", () => {
    const price = priceSeriesOptions(bars(), defaultChartState(), 5, () => {});
    expect((price.dataGrouping as { enabled: boolean }).enabled).toBe(false);
    expect(
      (volumeSeriesOptions([]).dataGrouping as { enabled: boolean }).enabled
    ).toBe(false);
  });

  it("places daily bars at noon UTC", () => {
    const { ts } = toSeriesArrays(bars());
    expect(ts[1]).toBe(barTimestamp("2026-09-16"));
  });
});

describe("effectiveType", () => {
  const synthetic = (): Bars => ({ ...bars(), candles: false, source: "synthetic" });

  it("keeps the requested type for real OHLC bars", () => {
    expect(effectiveType("candlestick", bars())).toBe("candlestick");
    expect(effectiveType("ohlc", bars())).toBe("ohlc");
  });

  it("downgrades candle-family types to a line for synthetic O=H=L=C bars", () => {
    expect(effectiveType("candlestick", synthetic())).toBe("line");
    expect(effectiveType("ohlc", synthetic())).toBe("line");
    expect(effectiveType("heikinashi", synthetic())).toBe("line");
    expect(effectiveType("hlc", synthetic())).toBe("line");
  });

  it("leaves line-family types alone even when synthetic", () => {
    expect(effectiveType("area", synthetic())).toBe("area");
    expect(effectiveType("line", synthetic())).toBe("line");
  });

  it("falls back to the requested type when there are no bars", () => {
    expect(effectiveType("candlestick", null)).toBe("candlestick");
  });

  it("makes priceSeriesOptions draw a line (not candles) for synthetic bars", () => {
    const price = priceSeriesOptions(
      synthetic(),
      { ...defaultChartState(), chartType: "candlestick" },
      5,
      () => {},
    );
    expect(price.type).toBe("line");
    // Line data is [x, y] pairs, not [x, o, h, l, c] tuples.
    expect((price.data as number[][])[0]).toHaveLength(2);
  });
});
