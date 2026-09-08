import { describe, expect, it } from "vitest";
import { normalQuantile, studentTCdf } from "./distributions";

describe("distributions", () => {
  it("studentTCdf(0) is 1/2", () => {
    expect(studentTCdf(0, 10)).toBeCloseTo(0.5, 10);
  });

  it("normalQuantile(0.975) ≈ 1.959964", () => {
    expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 4);
  });
});
