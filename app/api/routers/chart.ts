/**
 * Chart — single-asset OHLCV plus indicator catalogue and symbol search.
 *
 * Bars are cached on (asset, timeframe). Indicator params are applied after
 * the cache hit so changing RSI 14 → 21 never re-hits Yahoo.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { loadBars } from "../lib/bars";
import { assetOptions, RAW_SYMBOL_RE } from "../lib/assets";
import { TIMEFRAMES } from "../lib/timeframes";
import { computeIndicators, INDICATORS, INDICATOR_IDS } from "../lib/indicators";
import { fetchYahooSearch } from "../lib/providers";

const MIN = 60_000;
const SEARCH_TTL = 30 * MIN;

export const CHART_RANGES = ["24H", "7D", "30D", "90D", "6M", "1Y", "2Y", "5Y"] as const;

const Spec = z.object({
  id: z.enum(INDICATOR_IDS),
  params: z.record(z.string(), z.number()).optional(),
});

const BarsInput = z.object({
  asset: z.string().regex(RAW_SYMBOL_RE).default("EURUSD"),
  timeframe: z.enum(TIMEFRAMES).default("1D"),
  indicators: z.array(Spec).optional(),
});

export const chartRouter = createRouter({
  assets: publicQuery.query(() => ({
    assets: assetOptions(),
    stale: false,
    updatedAt: Date.now(),
  })),

  indicators: publicQuery.query(() => ({
    indicators: INDICATORS,
    stale: false,
    updatedAt: Date.now(),
  })),

  bars: publicQuery.input(BarsInput).query(async ({ input }) => {
    const r = await loadBars(input.asset, input.timeframe);
    const studies = computeIndicators(r.data, input.indicators ?? [], {
      candles: r.data.candles,
      volume: r.data.volume,
      intraday: r.data.dates.some((d) => d.includes("T")),
    });
    return { ...r.data, studies, stale: r.stale, updatedAt: r.updatedAt };
  }),

  search: publicQuery
    .input(z.object({ q: z.string().min(1).max(40) }))
    .query(async ({ input }) => {
      const r = await cached(
        cacheKey("chart:search:v1", { q: input.q.toLowerCase() }),
        SEARCH_TTL,
        () => fetchYahooSearch(input.q),
      );
      return { results: r.data, stale: r.stale, updatedAt: r.updatedAt };
    }),
});
