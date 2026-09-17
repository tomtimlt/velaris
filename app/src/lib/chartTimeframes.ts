/**
 * Chart timeframe tokens shared by the toolbar and the bars API.
 *
 * Lives under `src/` so the Vite client can import values. Files under
 * `api/` are served as the Hono API (`/api/...`) and 404 as ESM.
 */
export const TIMEFRAMES = [
  "5m",
  "15m",
  "30m",
  "1h",
  "4h",
  "1D",
  "1W",
  "1M",
] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

const TIMEFRAME_SET = new Set<string>(TIMEFRAMES);

/** Map a persisted / typed-in value onto a supported timeframe. `1m` is gone. */
export function sanitizeTimeframe(value: string): Timeframe {
  if (value === "1m") return "5m";
  if (TIMEFRAME_SET.has(value)) return value as Timeframe;
  return "1D";
}

/** Client poll + server cache: forming candle, not tick-by-tick. */
export function chartRefreshMs(tf: Timeframe): number {
  return tf === "1D" || tf === "1W" || tf === "1M" ? 30_000 : 20_000;
}
