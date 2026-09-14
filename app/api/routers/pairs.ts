/**
 * Pair screener and z-score backtest. Histories via cachedHistories — the
 * full catalogue at a given range is one cache entry, shared with /stat-lab.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cachedHistories } from "../lib/history";
import { coreAssets, assetOptions, isIntraday, rangeToken, WINDOW_DAYS, type AssetClass } from "../lib/assets";
import { pairSpread, screenPairs, zscoreBacktest, type PairScope } from "../lib/pairs";

const RANGES = ["90D", "1Y", "2Y", "5Y"] as const;
const CLASSES = ["forex", "equities", "commodities", "crypto"] as const;

const ScreenInput = z.object({
  range: z.enum(RANGES).default("1Y"),
  scope: z.enum(["class", "all"]).default("class"),
  klass: z.enum(CLASSES).default("forex"),
});

const DetailInput = ScreenInput.extend({
  a: z.string().default("EURUSD"),
  b: z.string().default("GBPUSD"),
  lookback: z.number().int().min(10).max(120).default(20),
  entry: z.number().min(0.5).max(5).default(2),
  exit: z.number().min(0).max(2).default(0.5),
});

export const pairsRouter = createRouter({
  assets: publicQuery.query(() => ({
    assets: assetOptions(),
    stale: false,
    updatedAt: Date.now(),
  })),

  screen: publicQuery.input(ScreenInput).query(async ({ input }) => {
    const days = WINDOW_DAYS[input.range] ?? 365;
    const intra = isIntraday(input.range);
    const r = await cachedHistories(
      coreAssets().map((a) => a.key),
      rangeToken(days, intra),
      days,
      intra,
    );
    const rows = screenPairs(r.data, {
      scope: input.scope as PairScope,
      klass: input.klass as AssetClass,
    });
    return { rows, stale: r.stale, updatedAt: r.updatedAt };
  }),

  detail: publicQuery.input(DetailInput).query(async ({ input }) => {
    const days = WINDOW_DAYS[input.range] ?? 365;
    const intra = isIntraday(input.range);
    const r = await cachedHistories(
      coreAssets().map((a) => a.key),
      rangeToken(days, intra),
      days,
      intra,
    );
    const ha = r.data[input.a];
    const hb = r.data[input.b];
    if (!ha || !hb) throw new Error(`No history for ${input.a}/${input.b}`);
    const spr = pairSpread(ha, hb);
    const bt = zscoreBacktest(spr.spread, spr.dates, input.lookback, input.entry, input.exit);
    return {
      a: input.a,
      b: input.b,
      beta: spr.beta,
      intercept: spr.intercept,
      ...bt,
      stale: r.stale,
      updatedAt: r.updatedAt,
    };
  }),
});
