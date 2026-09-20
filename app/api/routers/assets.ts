/**
 * Asset Overview — normalised percentage-change series per asset class.
 * Source: Yahoo Finance daily closes.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { alignOnAxis, fetchHistories } from "../lib/history";
import {
  boardAssets,
  isIntraday,
  rangeToken,
  WINDOW_DAYS,
  type Asset,
  type AssetClass,
} from "../lib/assets";

const MIN = 60_000;

const RangeInput = z.object({
  klass: z.enum(["forex", "equities", "commodities", "crypto", "companies"]),
  range: z.enum(["24H", "7D", "30D", "90D", "1Y"]).default("24H"),
});

/**
 * ponytail: no `source`/provenance field, so a fallback (ECB/LBMA/FRED) series is
 * indistinguishable from a primary Yahoo one on every multi-asset page that
 * consumes this. Exit path: carry `source` from the underlying `AssetOhlc`
 * (api/lib/history.ts) so the UI can flag non-primary series.
 */
export type AssetSeries = {
  key: string;
  label: string;
  /** Percentage change from the first date in the window. */
  points: { date: string; value: number }[];
  changePct: number;
  /** Latest close — a percentage move is not tradeable without the level. */
  last: number;
  /** Decimal places appropriate to the instrument's tick size. */
  digits: number;
};

/**
 * Decimal places matching how the instrument is actually quoted: 5 for FX
 * majors, 3 for JPY crosses, 2 for index and commodity levels, and more for
 * sub-dollar crypto where 2 would hide the whole move.
 */
function priceDigits(asset: { key: string; klass: AssetClass }, last: number): number {
  if (asset.klass === "forex") return asset.key.endsWith("JPY") ? 3 : 5;
  if (asset.klass === "crypto") {
    if (last < 1) return 5;
    return last < 100 ? 3 : 2;
  }
  return 2;
}

/**
 * Rebases every asset to 0% at the start of the window so instruments with
 * wildly different price scales are comparable in one frame.
 */
type BoardClass = AssetClass | "companies";

async function computeClass(klass: BoardClass, range: string): Promise<{
  series: AssetSeries[];
  unavailable: { key: string; label: string }[];
  windowDays: number;
  intraday: boolean;
}> {
  const days = WINDOW_DAYS[range] ?? 30;
  const intraday = isIntraday(range);
  const assets = boardAssets(klass);
  const histories = await fetchHistories(
    assets.map((a) => a.key),
    rangeToken(days, intraday),
    days,
    intraday,
  );

  // Intraday dates are full timestamps, so the cutoff has to be one too.
  const cutoffMs = Date.now() - days * 86400_000;
  const cutoff = intraday
    ? new Date(cutoffMs).toISOString()
    : new Date(cutoffMs).toISOString().slice(0, 10);
  // Per-asset closes for the window, before they share an axis.
  const windowed: { asset: Asset; dates: string[]; closes: number[] }[] = [];

  for (const asset of assets) {
    const h = histories[asset.key];
    if (!h) continue;

    const idx = h.dates.findIndex((d) => d >= cutoff);
    const start = idx === -1 ? 0 : idx;
    const dates = h.dates.slice(start);
    const closes = h.closes.slice(start);
    if (closes.length < 2 || !closes[0]) continue;

    windowed.push({ asset, dates, closes });
  }

  /**
   * Common time axis for the whole class.
   *
   * Instruments in one class do not share a bar count: the CAC trades
   * 07:00-15:30 while the US indices trade 13:30-20:00, and an FX pair simply
   * has no bar for a 15-minute slot that saw no tick. Leaving each series on
   * its own index put the CAC's 07:00 directly above the Dow's 13:30, drew any
   * series longer than the first one past the right edge of the frame, and
   * made the x labels — read from the first series — wrong for every other.
   * Before an instrument's first bar it sits at its own base, i.e. a flat 0%,
   * which is what "no move recorded yet" looks like on a percentage chart.
   */
  const { axis, aligned } = alignOnAxis(
    windowed.map((w) => ({ key: w.asset.key, dates: w.dates, values: w.closes })),
  );

  const series: AssetSeries[] = [];

  for (const { asset, closes } of windowed) {
    const base = closes[0];
    const points = axis.map((date, i) => ({
      date,
      value: ((aligned[asset.key][i] - base) / base) * 100,
    }));

    const last = closes[closes.length - 1];
    series.push({
      key: asset.key,
      label: asset.label,
      points,
      changePct: points[points.length - 1].value,
      last,
      digits: priceDigits(asset, last),
    });
  }

  if (series.length === 0) throw new Error(`No history available for ${klass}`);
  series.sort((a, b) => b.changePct - a.changePct);

  /**
   * Assets the upstream declined for this window. Reported rather than
   * silently dropped, so a instrument that is simply unavailable right now is
   * distinguishable from one that was never in the class.
   */
  const covered = new Set(series.map((s) => s.key));
  const unavailable = assets
    .filter((a) => !covered.has(a.key))
    .map((a) => ({ key: a.key, label: a.label }));

  return { series, unavailable, windowDays: days, intraday };
}

export const assetsRouter = createRouter({
  /** Percentage-change series for one asset class over a window. */
  overview: publicQuery.input(RangeInput).query(async ({ input }) => {
    /**
     * The cache TTL is what actually rations Yahoo, since every client poll
     * inside the window is served from memory. Intraday bars are 15 minutes
     * wide, so refreshing every three is already finer than the data — and
     * Yahoo's budget is cumulative enough that a 60s TTL kept the whole app
     * rate-limited. Daily closes move once a day.
     */
    const ttl = isIntraday(input.range) ? 3 * MIN : 10 * MIN;
    // No withRetry here: computeClass already fetches every symbol
    // independently (partial failures land in `unavailable`), so retrying the
    // whole class again right after a rate-limited response mostly just
    // triples the wait without a real chance of succeeding.
    const r = await cached(cacheKey("assets:overview:v7", input), ttl, () =>
      computeClass(input.klass, input.range),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
