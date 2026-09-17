/**
 * Trading timeframes and their provider mapping.
 *
 * Yahoo natively supports 1m, 2m, 5m, 15m, 30m, 60m, 90m, 1h, 1d, 5d, 1wk, 1mo.
 * The app exposes a curated set; gaps (e.g. 4h) are filled by aggregating a
 * smaller native interval so the UI never has to care which source delivered
 * the bar.
 *
 * Token list lives in `src/lib/chartTimeframes.ts` so the Vite client can
 * import values without hitting the `/api` Hono prefix.
 */
import type { Ohlc } from "./providers";
import { type Timeframe } from "../../src/lib/chartTimeframes";

export {
  TIMEFRAMES,
  sanitizeTimeframe,
  chartRefreshMs,
  type Timeframe,
} from "../../src/lib/chartTimeframes";

/** How a timeframe is produced. */
export type TfSpec = {
  /** Yahoo interval token passed to the v8 chart endpoint. */
  yahooInterval: string;
  /** Yahoo range token — the maximum window the interval supports. */
  yahooRange: string;
  /** Number of source bars to roll into one displayed bar. */
  aggregate: number;
  /** Source timestamps include time-of-day (ISO) rather than calendar date. */
  intraday: boolean;
  /** Coinbase granularity when Coinbase is preferred, otherwise null. */
  coinbaseGranularity: number | null;
};

export const TF_SPEC: Record<Timeframe, TfSpec> = {
  "5m": {
    yahooInterval: "5m",
    yahooRange: "60d",
    aggregate: 1,
    intraday: true,
    coinbaseGranularity: null,
  },
  "15m": {
    yahooInterval: "15m",
    yahooRange: "60d",
    aggregate: 1,
    intraday: true,
    coinbaseGranularity: 900,
  },
  "30m": {
    yahooInterval: "30m",
    yahooRange: "60d",
    aggregate: 1,
    intraday: true,
    coinbaseGranularity: null,
  },
  "1h": {
    yahooInterval: "1h",
    yahooRange: "730d",
    aggregate: 1,
    intraday: true,
    coinbaseGranularity: 3600,
  },
  "4h": {
    yahooInterval: "1h",
    yahooRange: "730d",
    aggregate: 4,
    intraday: true,
    coinbaseGranularity: null,
  },
  "1D": {
    yahooInterval: "1d",
    yahooRange: "10y",
    aggregate: 1,
    intraday: false,
    coinbaseGranularity: null,
  },
  "1W": {
    yahooInterval: "1wk",
    yahooRange: "max",
    aggregate: 1,
    intraday: false,
    coinbaseGranularity: null,
  },
  "1M": {
    yahooInterval: "1mo",
    yahooRange: "max",
    aggregate: 1,
    intraday: false,
    coinbaseGranularity: null,
  },
};

/**
 * Roll N consecutive OHLCV bars into one.
 *
 * The open is the first bar's open, the close the last bar's close, high/low
 * are the extremes, and volume is summed. A trailing incomplete bucket is kept
 * as-is so the chart always ends at the most recent available bar.
 */
export function aggregateOhlc(o: Ohlc, factor: number): Ohlc {
  if (factor <= 1) return o;
  const n = o.dates.length;
  const dates: string[] = [];
  const opens: number[] = [];
  const highs: number[] = [];
  const lows: number[] = [];
  const closes: number[] = [];
  const volumes: number[] = [];

  for (let i = 0; i < n; i += factor) {
    const end = Math.min(i + factor, n);
    dates.push(o.dates[end - 1]);
    opens.push(o.opens[i]);
    closes.push(o.closes[end - 1]);
    let high = o.highs[i];
    let low = o.lows[i];
    let vol = o.volumes[i];
    for (let j = i + 1; j < end; j++) {
      high = Math.max(high, o.highs[j]);
      low = Math.min(low, o.lows[j]);
      vol += o.volumes[j];
    }
    highs.push(high);
    lows.push(low);
    volumes.push(vol);
  }

  return { symbol: o.symbol, dates, opens, highs, lows, closes, volumes };
}
