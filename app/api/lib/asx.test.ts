import { describe, expect, it } from "vitest";
import { splitOdds } from "./asx";

describe("splitOdds", () => {
  it("files the probability under cut when the strip prices easing", () => {
    const o = splitOdds(32, -0.25);
    expect(o.cut).toBe(32);
    expect(o.hike).toBe(0);
    expect(o.hold).toBe(68);
    expect(o.expectedBps).toBeCloseTo(-8);
  });

  it("files it under hike when the strip prices tightening", () => {
    const o = splitOdds(32, 0.25);
    expect(o.hike).toBe(32);
    expect(o.cut).toBe(0);
    expect(o.expectedBps).toBeCloseTo(8);
  });

  it("reads a fully priced hold as no expected move", () => {
    const o = splitOdds(0, -0.25);
    expect(o.hold).toBe(100);
    expect(o.cut).toBe(0);
    expect(o.hike).toBe(0);
    expect(o.expectedBps).toBe(0);
    // Negative zero would survive toBe(0) but not this: it must be a plain 0.
    expect(Object.is(o.expectedBps, -0)).toBe(false);
  });

  it("scales a certain move to one full step", () => {
    expect(splitOdds(100, -0.25).expectedBps).toBeCloseTo(-25);
  });

  it("clamps a probability outside 0-100", () => {
    expect(splitOdds(140, 0.25).hike).toBe(100);
    expect(splitOdds(-5, 0.25).hold).toBe(100);
  });
});
