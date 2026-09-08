import { describe, expect, it } from "vitest";
import { areaPath, bandArea, linePath, linePathGapped, squareMarker, stepPath } from "./path";

const x = (i: number) => i * 10;
const y = (v: number) => 100 - v;

describe("linePath", () => {
  it("starts with a move and continues with line commands", () => {
    expect(linePath([0, 10, 20], x, y)).toBe("M0.00,100.00 L10.00,90.00 L20.00,80.00");
  });

  it("returns an empty string for no points", () => {
    expect(linePath([], x, y)).toBe("");
  });
});

describe("stepPath", () => {
  it("holds each value until the next sample", () => {
    // Two segments per step: across at the old value, then down to the new one.
    expect(stepPath([0, 10], x, y)).toBe("M0.00,100.00 L10.00,100.00 L10.00,90.00");
  });
});

describe("areaPath", () => {
  it("closes the line down to the baseline", () => {
    const d = areaPath([0, 10], x, y, 100);
    expect(d.startsWith("M0.00,100.00")).toBe(true);
    expect(d.endsWith("L10.00,100.00 L0.00,100.00 Z")).toBe(true);
  });

  it("uses the builder it is given so area and stroke stay aligned", () => {
    const d = areaPath([0, 10], x, y, 100, stepPath);
    expect(d).toContain("L10.00,100.00 L10.00,90.00");
  });

  it("returns an empty string for no points", () => {
    expect(areaPath([], x, y, 0)).toBe("");
  });
});

describe("linePathGapped", () => {
  it("starts a new move after each run of nulls", () => {
    expect(linePathGapped([null, 10, 20, null, 30], x, y)).toBe(
      "M10.00,90.00 L20.00,80.00 M40.00,70.00",
    );
  });

  it("returns an empty string when every value is null", () => {
    expect(linePathGapped([null, null], x, y)).toBe("");
  });
});

describe("bandArea", () => {
  it("closes a polygon between two series", () => {
    const d = bandArea([10, 20], [0, 0], x, y);
    expect(d.startsWith("M0.00,90.00")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
  });
});

describe("squareMarker", () => {
  it("centres the square on the point", () => {
    expect(squareMarker(10, 20, 6)).toEqual({ x: 7, y: 17, width: 6, height: 6 });
  });
});
