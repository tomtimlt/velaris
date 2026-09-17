/**
 * Shared bar loader for chart and backtest.
 *
 * Centralising the cache key prevents the two routers from drifting apart
 * when the key format changes (e.g. adding timeframe).
 */
import { cached, cacheKey } from "./http";
import { fetchAssetOhlc, type AssetOhlc } from "./history";
import { chartRefreshMs, type Timeframe } from "./timeframes";

/** Single point of entry for cached OHLCV bars. */
export async function loadBars(key: string, tf: Timeframe) {
  return cached<AssetOhlc>(
    cacheKey("chart:bars:v3", { key, tf }),
    chartRefreshMs(tf),
    () => fetchAssetOhlc(key, tf)
  );
}
