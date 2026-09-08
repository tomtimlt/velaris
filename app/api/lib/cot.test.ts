import { describe, expect, it } from "vitest";
import { deriveUsdSeries, type CotSeries } from "./cot";

function series(key: string, longPct: number, size = 1000): CotSeries {
  const long = Math.round((longPct / 100) * size);
  return {
    key,
    contract: `${key} contract`,
    points: [
      {
        date: "2026-08-11",
        long,
        short: size - long,
        openInterest: size,
        longPct,
      },
    ],
  };
}

describe("deriveUsdSeries", () => {
  it("inverts the aggregate stance of the foreign legs", () => {
    // Everyone long the foreign currency means everyone short the dollar.
    const usd = deriveUsdSeries([series("EUR", 80), series("JPY", 80)]);
    expect(usd?.points[0].longPct).toBeCloseTo(20);
  });

  it("sits at neutral when the legs are balanced", () => {
    const usd = deriveUsdSeries([series("EUR", 50), series("GBP", 50)]);
    expect(usd?.points[0].longPct).toBeCloseTo(50);
  });

  it("weights legs by open interest so a thin cross cannot swing it", () => {
    // A tiny, extremely bullish NZD position barely moves a huge neutral EUR one.
    const usd = deriveUsdSeries([series("EUR", 50, 100_000), series("NZD", 100, 10)]);
    expect(usd?.points[0].longPct).toBeCloseTo(50, 1);
  });

  it("ignores contracts that are not currency legs", () => {
    expect(deriveUsdSeries([series("GOLD", 90)])).toBeNull();
  });

  it("returns null when there is nothing to derive from", () => {
    expect(deriveUsdSeries([])).toBeNull();
  });

  it("labels the result as derived rather than a real contract", () => {
    const usd = deriveUsdSeries([series("EUR", 60)]);
    expect(usd?.key).toBe("USD");
    expect(usd?.contract).toMatch(/derived/i);
  });
});
