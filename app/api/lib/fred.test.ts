import { describe, expect, it } from "vitest";
import { transformSeries, type SeriesPoint } from "./fred";

/** Twelve monthly observations for `year`, each equal to `base`. */
function monthlyYear(year: number, base: number): SeriesPoint[] {
  return Array.from({ length: 12 }, (_, m) => ({
    date: `${year}-${String(m + 1).padStart(2, "0")}-01`,
    value: base,
  }));
}

describe("transformSeries", () => {
  it("leaves level series untouched", () => {
    const points = monthlyYear(2025, 100);
    expect(transformSeries(points, "level")).toBe(points);
    expect(transformSeries(points, undefined)).toBe(points);
  });

  it("computes year-on-year change by matching dates", () => {
    const points = [...monthlyYear(2024, 100), ...monthlyYear(2025, 110)];
    const yoy = transformSeries(points, "yoy");
    // Only the second year has a counterpart twelve months back.
    expect(yoy).toHaveLength(12);
    expect(yoy[0].date).toBe("2025-01-01");
    expect(yoy[0].value).toBeCloseTo(10);
  });

  it("keeps later months aligned when an observation is missing", () => {
    // October 2025 is absent, as with the suspended CPI release.
    const base = monthlyYear(2024, 100);
    const current = monthlyYear(2025, 110).filter((p) => !p.date.startsWith("2025-10"));
    const yoy = transformSeries([...base, ...current], "yoy");

    expect(yoy.some((p) => p.date.startsWith("2025-10"))).toBe(false);
    // November still compares against November, not against October.
    const nov = yoy.find((p) => p.date === "2025-11-01");
    expect(nov?.value).toBeCloseTo(10);
  });

  it("drops points whose year-ago base is zero", () => {
    const points = [
      { date: "2024-01-01", value: 0 },
      { date: "2025-01-01", value: 5 },
    ];
    expect(transformSeries(points, "yoy")).toHaveLength(0);
  });

  it("computes month-on-month change", () => {
    const points = [
      { date: "2025-01-01", value: 100 },
      { date: "2025-02-01", value: 105 },
    ];
    const mom = transformSeries(points, "mom");
    expect(mom).toHaveLength(1);
    expect(mom[0].value).toBeCloseTo(5);
  });

  it("computes absolute differences for level counts", () => {
    const points = [
      { date: "2025-01-01", value: 1000 },
      { date: "2025-02-01", value: 1150 },
    ];
    const diff = transformSeries(points, "diff");
    expect(diff).toEqual([{ date: "2025-02-01", value: 150 }]);
  });
});
