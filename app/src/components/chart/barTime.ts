/**
 * Bar timestamps and the default visible window.
 *
 * Daily/weekly/monthly payloads are calendar dates (`YYYY-MM-DD`). `Date.parse`
 * treats those as UTC midnight, which is the previous evening in the Americas
 * — Highcharts then draws the 1D candle on the wrong day. Noon UTC keeps the
 * candle on its calendar date in every civil timezone.
 */
export function barTimestamp(date: string): number {
  if (date.includes("T")) return Date.parse(date);
  return Date.parse(`${date}T12:00:00.000Z`);
}

/** Bars shown when a chart first opens or the symbol/timeframe changes. */
export const INITIAL_VISIBLE_BARS = 220;
const PAD_BARS = 8;

/** Default [min, max] so ~220 bars fill the pane with a little room on the right. */
export function visibleWindow(
  ts: number[],
  bars = INITIAL_VISIBLE_BARS,
  padBars = PAD_BARS
): { min: number; max: number } | null {
  if (ts.length < 2) return null;
  const last = ts[ts.length - 1];
  const startIdx = ts.length > bars ? ts.length - bars : 0;
  const min = ts[startIdx];
  const span = last - min;
  const steps = Math.max(ts.length - 1 - startIdx, 1);
  const barMs = span / steps;
  return { min, max: last + barMs * padBars };
}

/**
 * If the trader is watching the latest bars, keep the right edge stuck to
 * the newest candle as live updates arrive. Leave historical zooms alone.
 */
export function followLatest(
  ts: number[],
  current: { min: number; max: number }
): { min: number; max: number } | null {
  if (ts.length < 2) return null;
  const last = ts[ts.length - 1];
  const barMs = last - ts[ts.length - 2];
  if (!(barMs > 0)) return null;
  if (current.max < last - barMs * 10) return null;
  const max = last + barMs * PAD_BARS;
  const shift = max - current.max;
  if (shift === 0) return null;
  return { min: current.min + shift, max };
}
