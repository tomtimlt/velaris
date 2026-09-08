import { describe, expect, it } from "vitest";
import { toSyntheticOhlc, trimOhlc } from "./history";
import type { Ohlc } from "./providers";

function bars(dates: string[], close = 10): Ohlc {
  const n = dates.length;
  const closes = Array.from({ length: n }, () => close);
  return {
    symbol: "X",
    dates,
    closes,
    highs: closes.slice(),
    lows: closes.slice(),
    opens: closes.slice(),
    volumes: closes.map(() => 0),
  };
}

describe("trimOhlc", () => {
  it("keeps daily bars on or after the calendar cutoff", () => {
    const o = bars(["2026-01-01", "2026-06-01", "2026-06-10", "2026-09-01"]);
    const now = Date.parse("2026-09-02T00:00:00.000Z");
    const trimmed = trimOhlc(o, 90, now);
    // 90 calendar days before 2 Sep 2026 is 4 Jun 2026.
    expect(trimmed.dates).toEqual(["2026-06-10", "2026-09-01"]);
    expect(trimmed.closes).toHaveLength(2);
    expect(trimmed.opens).toHaveLength(2);
    expect(trimmed.volumes).toHaveLength(2);
  });

  it("keeps intraday bars on a rolling ISO window, not the calendar day", () => {
    const o = bars([
      "2026-09-01T10:00:00.000Z",
      "2026-09-01T22:00:00.000Z",
      "2026-09-02T10:00:00.000Z",
    ]);
    const now = Date.parse("2026-09-02T12:00:00.000Z");
    const trimmed = trimOhlc(o, 1, now);
    expect(trimmed.dates).toEqual(["2026-09-01T22:00:00.000Z", "2026-09-02T10:00:00.000Z"]);
  });

  it("returns the original series when every bar is already inside the window", () => {
    const o = bars(["2026-08-20", "2026-08-21"]);
    const now = Date.parse("2026-08-22T00:00:00.000Z");
    expect(trimOhlc(o, 30, now)).toBe(o);
  });
});

describe("toSyntheticOhlc", () => {
  it("sets candles false and copies the close onto O/H/L", () => {
    const syn = toSyntheticOhlc(
      { symbol: "EURUSD=X", dates: ["2026-01-01", "2026-01-02"], closes: [1.1, 1.2] },
      "EURUSD",
    );
    expect(syn.candles).toBe(false);
    expect(syn.volume).toBe(false);
    expect(syn.source).toBe("synthetic");
    expect(syn.opens).toEqual([1.1, 1.2]);
    expect(syn.highs).toEqual([1.1, 1.2]);
    expect(syn.lows).toEqual([1.1, 1.2]);
    expect(syn.closes).toEqual([1.1, 1.2]);
    expect(syn.volumes).toEqual([0, 0]);
  });
});
