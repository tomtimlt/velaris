/**
 * Seasonal overlay: each year is rebased to 100 and stacked on a 365-day
 * calendar so the average path is the typical intra-year shape, not a
 * 5-year timeline.
 */
import { dateOfDayIndex, dayIndex } from "./seasonalWindow";

export const SEASON_DAYS = 365;
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Light centred window so the average reads as a shape, not daily noise. */
export const AVERAGE_SMOOTH = 7;

export type SeasonalPoint = {
  day: number;
  /** Month name on the 1st, empty otherwise — the chart draws those ticks. */
  label: string;
  value: number;
};

export type YearlyPath = {
  year: number;
  values: number[];
};

/**
 * Fill weekend/holiday holes up to the last print. Does not invent the rest
 * of an incomplete year, so a path that stops in September cannot drag
 * October–December toward that September level.
 */
export function forwardFillGaps(values: (number | null)[]): (number | null)[] {
  let lastIdx = -1;
  for (let i = 0; i < values.length; i++) if (values[i] != null) lastIdx = i;
  const out = values.slice();
  let last: number | null = null;
  for (let i = 0; i <= lastIdx; i++) {
    if (out[i] != null) last = out[i];
    else if (last != null) out[i] = last;
  }
  return out;
}

export function smoothCentered(values: number[], window: number): number[] {
  if (window <= 1) return values.slice();
  const half = Math.floor(window / 2);
  return values.map((_, i) => {
    const from = Math.max(0, i - half);
    const to = Math.min(values.length - 1, i + half);
    let sum = 0;
    for (let j = from; j <= to; j++) sum += values[j];
    return sum / (to - from + 1);
  });
}

function meanAt(rows: (number | null)[][], i: number): number | null {
  let sum = 0;
  let n = 0;
  for (const row of rows) {
    const v = row[i];
    if (v != null) {
      sum += v;
      n++;
    }
  }
  return n > 0 ? sum / n : null;
}

export function monthTickLabel(day: number): string {
  const { month, day: d } = dateOfDayIndex(day);
  return d === 1 ? MONTHS[month - 1] : "";
}

export function seasonDayLabel(day: number): string {
  const { month, day: d } = dateOfDayIndex(day);
  return `${d} ${MONTHS[month - 1]}`;
}

/**
 * Overlay every year on the 0–364 calendar, then average. Years are aligned
 * before the mean so a Monday in one year is not averaged against a hole in
 * another — that mismatch is what made the average look like a seismograph.
 */
export function buildSeasonalPath(
  dates: Date[],
  closes: number[],
  opts?: { smooth?: number; maxYears?: number },
): { path: SeasonalPoint[]; yearly: YearlyPath[] } {
  const returns: number[] = [0];
  for (let i = 1; i < closes.length; i++) {
    const prev = closes[i - 1];
    returns.push(prev === 0 ? 0 : ((closes[i] - prev) / prev) * 100);
  }

  const byYear = new Map<number, { idx: number[]; ret: number[] }>();
  for (let i = 0; i < dates.length; i++) {
    const y = dates[i].getUTCFullYear();
    const entry = byYear.get(y) ?? { idx: [], ret: [] };
    entry.idx.push(dayIndex(dates[i].getUTCMonth() + 1, dates[i].getUTCDate()));
    entry.ret.push(returns[i]);
    byYear.set(y, entry);
  }

  const years = [...byYear.entries()].sort((a, b) => a[0] - b[0]);
  const aligned = years.map(([year, { idx, ret }]) => {
    const sparse: (number | null)[] = Array.from({ length: SEASON_DAYS }, () => null);
    let cum = 0;
    for (let i = 0; i < idx.length; i++) {
      if (i === 0) {
        cum = 0;
        sparse[idx[i]] = 100;
      } else {
        cum += ret[i];
        sparse[idx[i]] = 100 + cum;
      }
    }
    return { year, values: forwardFillGaps(sparse) };
  });

  const grids = aligned.map((y) => y.values);
  const raw: number[] = [];
  let carried = 100;
  for (let d = 0; d < SEASON_DAYS; d++) {
    const m = meanAt(grids, d);
    if (m != null) carried = m;
    raw.push(carried);
  }

  const avg = smoothCentered(raw, opts?.smooth ?? AVERAGE_SMOOTH);
  const path = avg.map((value, day) => ({
    day,
    label: monthTickLabel(day),
    value,
  }));

  const overlay = aligned.slice(-(opts?.maxYears ?? 8)).map(({ year, values }) => {
    let last = 100;
    return {
      year,
      values: values.map((v) => {
        if (v != null) last = v;
        return last;
      }),
    };
  });

  return { path, yearly: overlay };
}
