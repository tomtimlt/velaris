import { describe, expect, it } from "vitest";
import {
  buildSeasonalPath,
  forwardFillGaps,
  monthTickLabel,
  seasonDayLabel,
  smoothCentered,
} from "./seasonalPath";
import { dayIndex } from "./seasonalWindow";

function utc(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

describe("forwardFillGaps", () => {
  it("fills holes up to the last print and leaves the tail empty", () => {
    const src = [100, null, 102, null, null];
    expect(forwardFillGaps(src)).toEqual([100, 100, 102, null, null]);
  });
});

describe("smoothCentered", () => {
  it("flattens a one-day spike", () => {
    const out = smoothCentered([0, 0, 10, 0, 0], 3);
    expect(out[2]).toBeCloseTo(10 / 3);
    expect(out[2]).toBeLessThan(10);
  });
});

describe("monthTickLabel", () => {
  it("names the first of each month and stays quiet elsewhere", () => {
    expect(monthTickLabel(0)).toBe("Jan");
    expect(monthTickLabel(1)).toBe("");
    expect(monthTickLabel(dayIndex(6, 1))).toBe("Jun");
    expect(monthTickLabel(dayIndex(12, 1))).toBe("Dec");
    expect(monthTickLabel(dayIndex(12, 31))).toBe("");
  });
});

describe("buildSeasonalPath", () => {
  it("does not sawtooth when years print on alternating days", () => {
    const dates: Date[] = [];
    const closes: number[] = [];
    for (let day = 1; day <= 21; day += 2) {
      dates.push(utc(`2020-01-${String(day).padStart(2, "0")}`));
      closes.push(100 + day);
    }
    for (let day = 2; day <= 20; day += 2) {
      dates.push(utc(`2021-01-${String(day).padStart(2, "0")}`));
      closes.push(100 - day);
    }

    const naive: number[] = Array.from({ length: 365 }, () => 0);
    const buckets: number[][] = Array.from({ length: 365 }, () => []);
    const byYear = new Map<number, { idx: number[]; close: number[] }>();
    for (let i = 0; i < dates.length; i++) {
      const y = dates[i].getUTCFullYear();
      const e = byYear.get(y) ?? { idx: [], close: [] };
      e.idx.push(dayIndex(dates[i].getUTCMonth() + 1, dates[i].getUTCDate()));
      e.close.push(closes[i]);
      byYear.set(y, e);
    }
    for (const { idx, close } of byYear.values()) {
      let cum = 0;
      for (let i = 0; i < idx.length; i++) {
        if (i > 0) cum += ((close[i] - close[i - 1]) / close[i - 1]) * 100;
        buckets[idx[i]].push(100 + cum);
      }
    }
    let carried = 100;
    for (let d = 0; d < 365; d++) {
      if (buckets[d].length) carried = buckets[d].reduce((a, b) => a + b, 0) / buckets[d].length;
      naive[d] = carried;
    }

    const aligned = buildSeasonalPath(dates, closes, { smooth: 1 }).path.map((p) => p.value);
    const step = (xs: number[]) =>
      xs.slice(1, 21).reduce((m, v, i) => Math.max(m, Math.abs(v - xs[i]!)), 0);
    expect(step(aligned)).toBeLessThan(step(naive));
  });

  it("rebased years start at 100 and the average stays between them", () => {
    const dates: Date[] = [];
    const closes: number[] = [];
    for (let day = 1; day <= 10; day++) {
      dates.push(utc(`2020-03-${String(day).padStart(2, "0")}`));
      closes.push(100 + day);
    }
    for (let day = 1; day <= 10; day++) {
      dates.push(utc(`2021-03-${String(day).padStart(2, "0")}`));
      closes.push(100 - day);
    }
    const { path, yearly } = buildSeasonalPath(dates, closes, { smooth: 1 });
    expect(yearly).toHaveLength(2);
    expect(yearly[0].values[dayIndex(3, 1)]).toBe(100);
    expect(yearly[1].values[dayIndex(3, 1)]).toBe(100);
    const avg = path[dayIndex(3, 5)].value;
    const a = yearly[0].values[dayIndex(3, 5)];
    const b = yearly[1].values[dayIndex(3, 5)];
    expect(avg).toBeGreaterThan(Math.min(a, b) - 0.05);
    expect(avg).toBeLessThan(Math.max(a, b) + 0.05);
  });

  it("labels the axis with month names, not 1 Jan / 31 Dec", () => {
    const dates = [utc("2020-01-02"), utc("2020-06-15"), utc("2020-12-15")];
    const closes = [100, 101, 102];
    const { path } = buildSeasonalPath(dates, closes);
    const ticks = path.filter((p) => p.label);
    expect(ticks.map((t) => t.label)).toEqual([
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ]);
    expect(path[path.length - 1].label).toBe("");
    expect(seasonDayLabel(0)).toBe("1 Jan");
  });
});
