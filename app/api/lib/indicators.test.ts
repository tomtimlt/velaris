import { describe, expect, it } from "vitest";
import {
  computeIndicators,
  ema,
  rma,
  sma,
  wma,
  type IndicatorBars,
} from "./indicators";

function countNulls(xs: (number | null)[]): number {
  let n = 0;
  for (const v of xs) {
    if (v != null) break;
    n += 1;
  }
  return n;
}

function barsFromCloses(closes: number[], volume = 1): IndicatorBars {
  return {
    opens: closes.slice(),
    highs: closes.slice(),
    lows: closes.slice(),
    closes,
    volumes: closes.map(() => volume),
  };
}

describe("kernels", () => {
  it("SMA/EMA/WMA of a constant series equal that constant after warm-up", () => {
    const xs = Array.from({ length: 20 }, () => 7);
    for (const fn of [sma, ema, wma, rma]) {
      const out = fn(xs, 5);
      for (let i = 4; i < out.length; i++) expect(out[i]).toBeCloseTo(7, 12);
    }
  });

  it("warm-up is exactly period - 1 nulls, never a leading zero", () => {
    const xs = Array.from({ length: 12 }, (_, i) => i + 1);
    for (const period of [3, 5, 8]) {
      for (const fn of [sma, ema, wma, rma]) {
        const out = fn(xs, period);
        expect(countNulls(out)).toBe(period - 1);
        expect(out.slice(0, period - 1).every((v) => v === null)).toBe(true);
        expect(out[period - 1]).not.toBeNull();
        expect(out[period - 1]).not.toBe(0);
      }
    }
  });
});

describe("studies", () => {
  it("RSI of a monotonically increasing series is 100 after warm-up", () => {
    const closes = Array.from({ length: 40 }, (_, i) => 10 + i);
    const [rsi] = computeIndicators(barsFromCloses(closes), [{ id: "rsi", params: { period: 14 } }]);
    const values = rsi.outputs[0].values;
    const first = values.findIndex((v) => v != null);
    expect(first).toBeGreaterThan(0);
    for (let i = first; i < values.length; i++) expect(values[i]).toBe(100);
  });

  it("Bollinger mid is identical to SMA of the same period", () => {
    const closes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
    const mid = computeIndicators(barsFromCloses(closes), [{ id: "bbands", params: { period: 5, mult: 2 } }])[0]
      .outputs[0].values;
    const ref = sma(closes, 5);
    expect(mid).toEqual(ref);
  });

  it("MACD histogram equals macd minus signal", () => {
    const closes = Array.from({ length: 80 }, (_, i) => 50 + Math.sin(i / 5) * 4 + i * 0.05);
    const study = computeIndicators(barsFromCloses(closes), [{ id: "macd" }])[0];
    const macd = study.outputs.find((o) => o.key === "macd")!.values;
    const signal = study.outputs.find((o) => o.key === "signal")!.values;
    const hist = study.outputs.find((o) => o.key === "hist")!.values;
    for (let i = 0; i < hist.length; i++) {
      const m = macd[i];
      const s = signal[i];
      if (m == null || s == null) {
        expect(hist[i]).toBeNull();
      } else {
        expect(hist[i]).toBeCloseTo(m - s, 12);
      }
    }
  });

  it("drops a needsVolume spec when caps.volume is false", () => {
    const bars = barsFromCloses([1, 2, 3, 4, 5, 6], 0);
    const out = computeIndicators(bars, [{ id: "obv" }, { id: "sma", params: { period: 3 } }], {
      volume: false,
    });
    expect(out.map((s) => s.id)).toEqual(["sma"]);
  });

  it("drops VWAP on daily bars and needsHl studies on synthesised candles", () => {
    const bars = barsFromCloses(Array.from({ length: 30 }, (_, i) => 100 + i));
    const out = computeIndicators(
      bars,
      [{ id: "vwap" }, { id: "atr" }, { id: "ema", params: { period: 5 } }],
      { candles: false, volume: true, intraday: false },
    );
    expect(out.map((s) => s.id)).toEqual(["ema"]);
  });
});
