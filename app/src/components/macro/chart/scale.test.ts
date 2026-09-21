import { describe, expect, it } from "vitest";
import { createPlot, floatIndexAt, lerpAt, linearDomain, niceStep, pearson, toPercentChange, barIndexAt, createBarPlot } from "./scale";

describe("niceStep", () => {
  it("rounds up to 1/2/5/10 times a power of ten", () => {
    expect(niceStep(0.8)).toBe(1);
    expect(niceStep(1.4)).toBe(2);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(7)).toBe(10);
    expect(niceStep(23)).toBe(50);
  });

  it("falls back to 1 for degenerate input", () => {
    expect(niceStep(0)).toBe(1);
    expect(niceStep(-4)).toBe(1);
    expect(niceStep(Number.NaN)).toBe(1);
  });
});

describe("linearDomain", () => {
  it("pads the range and produces ticks inside it", () => {
    const d = linearDomain([1, 5, 3]);
    expect(d.min).toBeLessThan(1);
    expect(d.max).toBeGreaterThan(5);
    for (const t of d.ticks) {
      expect(t).toBeGreaterThanOrEqual(d.min);
      expect(t).toBeLessThanOrEqual(d.max);
    }
  });

  it("keeps zero inside the domain when anchored", () => {
    const d = linearDomain([4, 6, 8], { anchorZero: true });
    expect(d.min).toBeLessThanOrEqual(0);
  });

  it("does not anchor zero by default", () => {
    const d = linearDomain([4, 6, 8]);
    expect(d.min).toBeGreaterThan(0);
  });

  it("survives an all-equal series", () => {
    const d = linearDomain([2, 2, 2]);
    expect(Number.isFinite(d.min)).toBe(true);
    expect(d.max).toBeGreaterThan(d.min);
  });

  it("ignores non-finite values", () => {
    const d = linearDomain([1, Number.NaN, 3, Number.POSITIVE_INFINITY]);
    expect(Number.isFinite(d.min)).toBe(true);
    expect(Number.isFinite(d.max)).toBe(true);
  });
});

describe("createPlot", () => {
  const plot = createPlot(200, 100, 5, { min: 0, max: 10 }, { left: 0, right: 0, top: 0, bottom: 0 });

  it("maps the first and last index to the plot edges", () => {
    expect(plot.x(0)).toBe(0);
    expect(plot.x(4)).toBe(200);
  });

  it("inverts the y axis so larger values sit higher", () => {
    expect(plot.y(10)).toBe(0);
    expect(plot.y(0)).toBe(100);
  });

  it("snaps a pixel position to the nearest index and clamps", () => {
    expect(plot.indexAt(0)).toBe(0);
    expect(plot.indexAt(200)).toBe(4);
    expect(plot.indexAt(-50)).toBe(0);
    expect(plot.indexAt(9999)).toBe(4);
  });

  it("is not ready without a usable area", () => {
    expect(createPlot(0, 0, 5, { min: 0, max: 1 }).ready).toBe(false);
    expect(createPlot(200, 100, 1, { min: 0, max: 1 }).ready).toBe(false);
  });
});

describe("barIndexAt", () => {
  it("floors into the slot under the cursor", () => {
    expect(barIndexAt(0, 120, 12)).toBe(0);
    expect(barIndexAt(9, 120, 12)).toBe(0);
    expect(barIndexAt(10, 120, 12)).toBe(1);
    expect(barIndexAt(119, 120, 12)).toBe(11);
  });

  it("clamps past the last bar", () => {
    expect(barIndexAt(-4, 120, 12)).toBe(0);
    expect(barIndexAt(400, 120, 12)).toBe(11);
  });
});

describe("createBarPlot", () => {
  const plot = createBarPlot(120, 80, 4, { min: 0, max: 10 }, { left: 0, right: 0, top: 0, bottom: 0 });

  it("centres x on each bar slot", () => {
    expect(plot.x(0)).toBe(15);
    expect(plot.x(3)).toBe(105);
  });

  it("is ready with a single bar", () => {
    expect(createBarPlot(120, 80, 1, { min: 0, max: 1 }).ready).toBe(true);
  });
});

describe("pearson", () => {
  it("is 1 for identical series and -1 when inverted", () => {
    expect(pearson([1, 2, 3, 4], [1, 2, 3, 4])).toBeCloseTo(1);
    expect(pearson([1, 2, 3, 4], [4, 3, 2, 1])).toBeCloseTo(-1);
  });

  it("is 0 when one side has no variance", () => {
    expect(pearson([1, 2, 3], [5, 5, 5])).toBe(0);
  });

  it("needs at least two paired samples", () => {
    expect(pearson([1], [1])).toBe(0);
  });
});

describe("toPercentChange", () => {
  it("rebases to the first usable value", () => {
    expect(toPercentChange([100, 110, 90])).toEqual([0, 10, -10]);
  });

  it("skips leading zeros when choosing the base", () => {
    expect(toPercentChange([0, 200, 100])[2]).toBe(-50);
  });
});

describe("lerpAt", () => {
  it("interpolates between neighbouring samples", () => {
    expect(lerpAt([0, 10, 20], 0)).toBe(0);
    expect(lerpAt([0, 10, 20], 0.5)).toBe(5);
    expect(lerpAt([0, 10, 20], 2)).toBe(20);
  });

  it("clamps past the ends and survives empty input", () => {
    expect(lerpAt([4, 8], -2)).toBe(4);
    expect(lerpAt([4, 8], 9)).toBe(8);
    expect(lerpAt([], 1)).toBe(0);
  });
});

describe("floatIndexAt", () => {
  it("maps plot-relative pixels onto a fractional index", () => {
    expect(floatIndexAt(0, 100, 5)).toBe(0);
    expect(floatIndexAt(100, 100, 5)).toBe(4);
    expect(floatIndexAt(25, 100, 5)).toBe(1);
  });

  it("clamps and ignores degenerate geometry", () => {
    expect(floatIndexAt(-10, 100, 5)).toBe(0);
    expect(floatIndexAt(999, 100, 5)).toBe(4);
    expect(floatIndexAt(50, 0, 5)).toBe(0);
  });
});
