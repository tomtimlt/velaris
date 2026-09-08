/**
 * Shared bar loader for chart and backtest.
 *
 * Centralising the cache key prevents the two routers from drifting apart
 * when the key format changes (e.g. adding timeframe).
 */
import { cached, cacheKey } from "./http";
import { fetchAssetOhlc, type AssetOhlc } from "./history";
import type { Timeframe } from "./timeframes";

const BARS_TTL = 10 * 60_000;

/** Single point of entry for cached OHLCV bars. */
export async function loadBars(key: string, tf: Timeframe) {
  return cached<AssetOhlc>(cacheKey("chart:bars:v2", { key, tf }), BARS_TTL, () => fetchAssetOhlc(key, tf));
}
