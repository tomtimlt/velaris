import { describe, expect, it } from "vitest";
import { shockOf, surpriseBand } from "./calendar";

describe("surpriseBand", () => {
  it("needs four historical surprises", () => {
    expect(surpriseBand([{ actual: 3, consensus: 3 }], 3)).toBeNull();
  });

  it("puts a ±1σ band around the consensus", () => {
    const samples = [
      { actual: 3.1, consensus: 3.0 },
      { actual: 2.9, consensus: 3.0 },
      { actual: 3.2, consensus: 3.0 },
      { actual: 2.8, consensus: 3.0 },
    ];
    const band = surpriseBand(samples, 3);
    expect(band).not.toBeNull();
    expect(band!.low).toBeLessThan(3);
    expect(band!.high).toBeGreaterThan(3);
    expect(band!.high - band!.low).toBeCloseTo(2 * band!.sigma, 8);
  });
});

describe("shockOf", () => {
  it("treats a miss of the point forecast as quiet if it stays in range", () => {
    expect(shockOf(2.7, 3, 2.5, 3.5)).toBe(0);
    expect(shockOf(3.6, 3, 2.5, 3.5)).toBe(1);
    expect(shockOf(2.4, 3, 2.5, 3.5)).toBe(-1);
  });

  it("falls back to the point forecast when no range is known", () => {
    expect(shockOf(3.1, 3, null, null)).toBe(1);
    expect(shockOf(3, 3, null, null)).toBe(0);
  });
});
