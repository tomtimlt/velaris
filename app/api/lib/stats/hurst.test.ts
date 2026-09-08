import { describe, expect, it } from "vitest";
import { mulberry32 } from "../backtest/random";
import { hurstRs } from "./hurst";

describe("hurstRs", () => {
  it("is ≈ 0.5 on a seeded random walk's increments", () => {
    const rng = mulberry32(11);
    const xs = Array.from({ length: 2048 }, () => rng() - 0.5);
    expect(hurstRs(xs)).toBeCloseTo(0.5, 1);
  });
});
