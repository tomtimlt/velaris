import { describe, expect, it } from "vitest";
import { acf, pacf } from "./autocorr";

describe("acf/pacf", () => {
  it("acf[0] === 1 and pacf[1] === acf[1]", () => {
    const xs = [1, 2, 1.5, 3, 2.2, 4, 3.1, 5, 4.4, 6, 5.2, 7];
    const a = acf(xs, 5);
    const p = pacf(xs, 5);
    expect(a[0]).toBe(1);
    expect(p[1]).toBeCloseTo(a[1], 12);
  });
});
