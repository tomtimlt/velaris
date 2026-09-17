import { describe, expect, it } from "vitest";
import {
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
