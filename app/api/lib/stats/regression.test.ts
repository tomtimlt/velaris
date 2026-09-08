import { describe, expect, it } from "vitest";
import { olsSimple } from "./regression";

describe("ols", () => {
  it("recovers y = 3 + 2x with r2 === 1", () => {
    const x = [1, 2, 3, 4, 5, 6, 7, 8];
    const y = x.map((v) => 3 + 2 * v);
    const r = olsSimple(y, x);
    expect(r.coefficients[0]).toBeCloseTo(3, 10);
    expect(r.coefficients[1]).toBeCloseTo(2, 10);
    expect(r.r2).toBeCloseTo(1, 12);
  });
});
