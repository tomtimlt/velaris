import { describe, expect, it } from "vitest";
import { backtestWindow, dateOfDayIndex, dayIndex } from "./seasonalWindow";

/** Daily bars for one calendar month across several years. */
function series(years: number[], month: string, closesPerYear: number[][]) {
  const dates: string[] = [];
  const closes: number[] = [];
  years.forEach((y, yi) => {
    closesPerYear[yi].forEach((c, di) => {
      dates.push(`${y}-${month}-${String(di + 1).padStart(2, "0")}`);
      closes.push(c);
    });
  });
  return { dates, closes };
}

describe("dayIndex", () => {
  it("is zero-based from 1 January", () => {
    expect(dayIndex(1, 1)).toBe(0);
    expect(dayIndex(2, 1)).toBe(31);
  });

  it("clamps inside the year", () => {
    expect(dayIndex(12, 31)).toBeLessThanOrEqual(364);
  });

  it("round-trips through dateOfDayIndex", () => {
    for (const [month, day] of [
      [1, 1],
      [8, 1],
      [8, 30],
      [12, 31],
    ] as const) {
      const idx = dayIndex(month, day);
      expect(dateOfDayIndex(idx)).toEqual({ month, day });
    }
  });
});

describe("backtestWindow", () => {
  const aug1 = dayIndex(8, 1);
  const aug5 = dayIndex(8, 5);

  it("returns one trade per year, entry to exit", () => {
    const { dates, closes } = series(
      [2024, 2025],
      "08",
      [
        [100, 101, 102, 103, 104],
        [200, 198, 196, 194, 192],
      ],
    );
    const s = backtestWindow({ dates, closes }, aug1, aug5);

    expect(s.years).toBe(2);
    expect(s.trades[0].year).toBe(2024);
    expect(s.trades[0].entry).toBe(100);
    expect(s.trades[0].exit).toBe(104);
    expect(s.trades[0].ret).toBeCloseTo(4);
    expect(s.trades[1].ret).toBeCloseTo(-4);
  });

  it("counts a win rate over the years traded", () => {
    const { dates, closes } = series(
      [2023, 2024, 2025, 2026],
      "08",
      [
        [100, 110],
        [100, 105],
        [100, 90],
        [100, 101],
      ],
    );
    const s = backtestWindow({ dates, closes }, aug1, aug5);
    expect(s.years).toBe(4);
    expect(s.wins).toBe(3);
    expect(s.winRate).toBeCloseTo(75);
    expect(s.best).toBeCloseTo(10);
    expect(s.worst).toBeCloseTo(-10);
  });

  it("measures run-up and drawdown against the entry, not the close", () => {
    // Rises 6% then closes below entry: the excursion still counts.
    const { dates, closes } = series([2025], "08", [[100, 106, 94, 98]]);
    const s = backtestWindow({ dates, closes }, aug1, aug5);

    expect(s.trades[0].ret).toBeCloseTo(-2);
    expect(s.trades[0].runUp).toBeCloseTo(6);
    expect(s.trades[0].drawdown).toBeCloseTo(-6);
  });

  it("takes the median of an even count as the midpoint of the two centre values", () => {
    const { dates, closes } = series(
      [2023, 2024, 2025, 2026],
      "08",
      [
        [100, 102],
        [100, 104],
        [100, 106],
        [100, 108],
      ],
    );
    const s = backtestWindow({ dates, closes }, aug1, aug5);
    expect(s.median).toBeCloseTo(5);
    expect(s.average).toBeCloseTo(5);
  });

  it("ignores a year with a single bar in the window", () => {
    const dates = ["2024-08-01", "2024-08-05", "2025-08-01"];
    const closes = [100, 110, 100];
    const s = backtestWindow({ dates, closes }, aug1, aug5);
    expect(s.years).toBe(1);
    expect(s.trades[0].year).toBe(2024);
  });

  it("files a year-end window under the year it was entered", () => {
    // 20 Dec to 10 Jan: entered in 2024, exited in 2025.
    const dates = ["2024-12-20", "2024-12-30", "2025-01-05", "2025-01-10"];
    const closes = [100, 102, 104, 110];
    const s = backtestWindow({ dates, closes }, dayIndex(12, 20), dayIndex(1, 10));

    expect(s.years).toBe(1);
    expect(s.trades[0].year).toBe(2024);
    expect(s.trades[0].entryDate).toBe("2024-12-20");
    expect(s.trades[0].exitDate).toBe("2025-01-10");
    expect(s.trades[0].ret).toBeCloseTo(10);
  });

  it("is empty rather than NaN with no data in range", () => {
    const s = backtestWindow({ dates: ["2025-03-01"], closes: [100] }, aug1, aug5);
    expect(s.years).toBe(0);
    expect(s.winRate).toBe(0);
    expect(s.average).toBe(0);
    expect(s.maxDrawdown).toBe(0);
  });
});

describe("backtestWindow maxYears", () => {
  it("keeps only the most recent N windows, and scores them alone", () => {
    const dates: string[] = [];
    const closes: number[] = [];
    // 2021 loses 10%; the three later years each gain.
    const perYear: Record<number, number[]> = {
      2021: [100, 90],
      2022: [100, 101],
      2023: [100, 102],
      2024: [100, 103],
    };
    for (const [y, cs] of Object.entries(perYear)) {
      cs.forEach((c, i) => {
        dates.push(`${y}-08-0${i + 1}`);
        closes.push(c);
      });
    }
    const all = backtestWindow({ dates, closes }, dayIndex(8, 1), dayIndex(8, 5));
    expect(all.years).toBe(4);
    expect(all.winRate).toBeCloseTo(75);

    const last3 = backtestWindow({ dates, closes }, dayIndex(8, 1), dayIndex(8, 5), 3);
    expect(last3.years).toBe(3);
    expect(last3.trades[0].year).toBe(2022);
    // The losing year is outside the sample, so nothing drags the stats.
    expect(last3.winRate).toBeCloseTo(100);
    expect(last3.worst).toBeCloseTo(1);
  });
});

describe("backtestWindow asOf", () => {
  const dates = ["2025-08-01", "2025-08-20", "2026-08-01", "2026-08-20"];
  const closes = [100, 90, 100, 110];

  it("excludes a window that has not reached its exit date", () => {
    // 26 Aug 2026: the 2026 window (ends 30 Aug) is still running.
    const s = backtestWindow({ dates, closes }, dayIndex(8, 1), dayIndex(8, 30), undefined, "2026-08-26");
    expect(s.years).toBe(1);
    expect(s.trades[0].year).toBe(2025);
    // The open 2026 winner must not lift the historical win rate.
    expect(s.winRate).toBeCloseTo(0);
  });

  it("includes it once the window has closed", () => {
    const s = backtestWindow({ dates, closes }, dayIndex(8, 1), dayIndex(8, 30), undefined, "2026-09-15");
    expect(s.years).toBe(2);
    expect(s.winRate).toBeCloseTo(50);
  });
});

describe("backtestWindow intraday extremes", () => {
  it("measures excursions from highs and lows, not closes", () => {
    // Closes never leave 100-101, but the session ranged 95-107.
    const bars = {
      dates: ["2025-08-01", "2025-08-10", "2025-08-20"],
      closes: [100, 101, 101],
      highs: [100, 107, 101],
      lows: [100, 95, 101],
    };
    const s = backtestWindow(bars, dayIndex(8, 1), dayIndex(8, 25), undefined, "2026-01-01");

    expect(s.trades[0].ret).toBeCloseTo(1);
    expect(s.trades[0].runUp).toBeCloseTo(7);
    expect(s.trades[0].drawdown).toBeCloseTo(-5);
  });

  it("falls back to closes when a source publishes no extremes", () => {
    const bars = {
      dates: ["2025-08-01", "2025-08-10", "2025-08-20"],
      closes: [100, 104, 101],
    };
    const s = backtestWindow(bars, dayIndex(8, 1), dayIndex(8, 25), undefined, "2026-01-01");
    expect(s.trades[0].runUp).toBeCloseTo(4);
    expect(s.trades[0].drawdown).toBeCloseTo(0);
  });
});
