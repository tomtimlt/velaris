/**
 * Seasonal window backtest: hold an instrument between the same two calendar
 * dates every year, and report what that trade actually did.
 *
 * The aggregate seasonal path answers "when does this asset tend to rise";
 * this answers the question a trader acts on — "if I had taken that window
 * every year, how often did it work, and what did I sit through". Kept apart
 * from the router so the statistics are testable without a price feed.
 */

export type YearTrade = {
  year: number;
  entryDate: string;
  exitDate: string;
  entry: number;
  exit: number;
  /** Close-to-close return over the window, percent. */
  ret: number;
  /** Best unrealised gain reached inside the window, percent. */
  runUp: number;
  /** Worst unrealised loss reached inside the window, percent, negative. */
  drawdown: number;
};

export type WindowStats = {
  trades: YearTrade[];
  years: number;
  wins: number;
  winRate: number;
  average: number;
  median: number;
  best: number;
  worst: number;
  avgRunUp: number;
  avgDrawdown: number;
  maxRunUp: number;
  maxDrawdown: number;
};

/** Day-of-year index, 0-364, with 29 February folded onto 28 so years align. */
export function dayIndex(month: number, day: number): number {
  const idx = Math.floor((Date.UTC(2001, month - 1, day) - Date.UTC(2001, 0, 1)) / 86400_000);
  return Math.min(364, Math.max(0, idx));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

const mean = (values: number[]) =>
  values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;

/**
 * Splits a series into one trade per year.
 *
 * A window that wraps the new year (e.g. 15 Dec to 15 Jan) is entered in one
 * year and exited in the next, so the trade is filed under its entry year —
 * that is the year a trader would have opened it.
 */
export type Bars = {
  dates: string[];
  closes: number[];
  /**
   * Intraday extremes. Omitted for sources that publish a single daily rate
   * (Frankfurter FX), where the close is the only price there is.
   */
  highs?: number[];
  lows?: number[];
};

export function backtestWindow(
  bars: Bars,
  startIdx: number,
  endIdx: number,
  /**
   * Most recent N windows to keep. A "10Y" control has to mean ten trades:
   * a ten-year cutoff spans eleven Augusts whenever today is past the
   * window, and reporting eleven under a 10Y label would misstate the
   * sample the win rate is drawn from.
   */
  maxYears?: number,
  /**
   * Cut-off for "already happened", as an ISO date. The current year's window
   * is usually still running when the page is opened, and scoring a trade
   * that has not reached its exit date yet would report an open position as
   * a historical result — inflating the win rate with a bet still on the
   * table. Defaults to today; injected in tests to keep them deterministic.
   */
  asOf: string = new Date().toISOString().slice(0, 10),
): WindowStats {
  const { dates, closes } = bars;
  const highs = bars.highs ?? closes;
  const lows = bars.lows ?? closes;
  const wraps = endIdx < startIdx;
  const byYear = new Map<number, { i: number; doy: number }[]>();

  for (let i = 0; i < dates.length; i++) {
    const d = new Date(`${dates[i]}T00:00:00Z`);
    const year = d.getUTCFullYear();
    const doy = dayIndex(d.getUTCMonth() + 1, d.getUTCDate());

    const inWindow = wraps ? doy >= startIdx || doy <= endIdx : doy >= startIdx && doy <= endIdx;
    if (!inWindow) continue;

    // For a wrapping window the tail of the year opens the trade that the
    // head of the next year closes, so both file under the opening year.
    const bucket = wraps && doy <= endIdx ? year - 1 : year;
    const list = byYear.get(bucket) ?? [];
    list.push({ i, doy });
    byYear.set(bucket, list);
  }

  const trades: YearTrade[] = [];
  for (const [year, points] of [...byYear.entries()].sort((a, b) => a[0] - b[0])) {
    // A window needs both an entry and an exit; a year with a single bar in
    // range (a partial year at either end of the history) is not a trade.
    if (points.length < 2) continue;
    points.sort((a, b) => a.i - b.i);

    // The window's own end date, which is next year's when it wraps.
    const closeYear = wraps ? year + 1 : year;
    const endsOn = new Date(Date.UTC(closeYear, 0, 1 + endIdx)).toISOString().slice(0, 10);
    if (endsOn > asOf) continue;

    const entryPoint = points[0];
    const exitPoint = points[points.length - 1];
    const entry = closes[entryPoint.i];
    const exit = closes[exitPoint.i];
    if (!Number.isFinite(entry) || !Number.isFinite(exit) || entry === 0) continue;

    // Excursions read the intraday extremes, not the closes: being 3% under
    // water mid-session is what the trader actually sat through, whether or
    // not the day closed back near the entry.
    let peak = entry;
    let trough = entry;
    for (const p of points) {
      if (highs[p.i] > peak) peak = highs[p.i];
      if (lows[p.i] < trough) trough = lows[p.i];
    }

    trades.push({
      year,
      entryDate: dates[entryPoint.i],
      exitDate: dates[exitPoint.i],
      entry,
      exit,
      ret: ((exit - entry) / entry) * 100,
      runUp: ((peak - entry) / entry) * 100,
      drawdown: ((trough - entry) / entry) * 100,
    });
  }

  const kept = maxYears != null && trades.length > maxYears ? trades.slice(-maxYears) : trades;

  const rets = kept.map((t) => t.ret);
  const wins = rets.filter((r) => r > 0).length;

  return {
    trades: kept,
    years: kept.length,
    wins,
    winRate: kept.length === 0 ? 0 : (wins / kept.length) * 100,
    average: mean(rets),
    median: median(rets),
    best: rets.length === 0 ? 0 : Math.max(...rets),
    worst: rets.length === 0 ? 0 : Math.min(...rets),
    avgRunUp: mean(kept.map((t) => t.runUp)),
    avgDrawdown: mean(kept.map((t) => t.drawdown)),
    maxRunUp: kept.length === 0 ? 0 : Math.max(...kept.map((t) => t.runUp)),
    maxDrawdown: kept.length === 0 ? 0 : Math.min(...kept.map((t) => t.drawdown)),
  };
}
