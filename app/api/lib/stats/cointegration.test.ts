import { describe, expect, it } from "vitest";
import { mulberry32 } from "../backtest/random";
import { halfLife } from "./cointegration";

describe("halfLife", () => {
  it("is 1 for an AR(1) with φ = 0.5", () => {
    const rng = mulberry32(3);
    let y = 0;
    const xs: number[] = [];
    for (let i = 0; i < 4000; i++) {
      y = 0.5 * y + (rng() - 0.5);
      xs.push(y);
    }
    expect(halfLife(xs)).toBeCloseTo(1, 1);
  });

  it("is null on a trending series, not 0", () => {
    const trend = Array.from({ length: 80 }, (_, i) => i);
    expect(halfLife(trend)).toBeNull();
  });
});
