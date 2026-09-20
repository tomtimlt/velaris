/**
 * Seasonality — average intra-year path and calendar-effect distributions.
 * Source: Yahoo Finance daily closes (up to 25 years).
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { fetchAssetHistory } from "../lib/history";
import { fetchYahooOhlc } from "../lib/providers";
import { ASSETS, assetByKey } from "../lib/assets";
import { backtestWindow, dayIndex } from "../lib/seasonalWindow";
import { buildSeasonalPath, MONTHS } from "../lib/seasonalPath";

const MIN = 60_000;

const Input = z.object({
  asset: z.string().default("EURUSD"),
  years: z.enum(["5", "10", "25"]).default("25"),
});

const WindowInput = Input.extend({
  /** Entry and exit as calendar days; the year is what varies. */
  startMonth: z.number().int().min(1).max(12).default(8),
  startDay: z.number().int().min(1).max(31).default(1),
  endMonth: z.number().int().min(1).max(12).default(8),
  endDay: z.number().int().min(1).max(31).default(30),
});

/**
 * Trimmed daily closes for an instrument, cached apart from the statistics
 * built on them: the profile and the window backtest read the same history,
 * and fetching 25 years of bars twice for one page view would be wasteful.
 */
async function seasonalSeries(assetKey: string, years: number) {
  const asset = assetByKey(assetKey);
  if (!asset) throw new Error(`Unknown asset ${assetKey}`);

  const range = years <= 5 ? "5y" : years <= 10 ? "10y" : "25y";
  const cutoff = new Date(Date.now() - years * 365.25 * 86400_000).toISOString().slice(0, 10);

  /**
   * OHLC first, so run-up and drawdown can use intraday extremes; the
   * close-only path stays as the fallback for anything Yahoo does not carry
   * (FX pairs served by Frankfurter), where the close is the only price.
   */
  const ohlc = await fetchYahooOhlc(asset.symbol, range);
  const src = ohlc ?? (await fetchAssetHistory(asset.key, range, Math.ceil(years * 366)));

  const dates: string[] = [];
  const closes: number[] = [];
  const highs: number[] = [];
  const lows: number[] = [];
  for (let i = 0; i < src.dates.length; i++) {
    if (src.dates[i] < cutoff) continue;
    dates.push(src.dates[i]);
    closes.push(src.closes[i]);
    highs.push(ohlc ? ohlc.highs[i] : src.closes[i]);
    lows.push(ohlc ? ohlc.lows[i] : src.closes[i]);
  }
  if (closes.length < 60) throw new Error(`Insufficient history for ${assetKey}`);
  return { asset, dates, closes, highs, lows, intraday: ohlc != null };
}

async function cachedSeries(assetKey: string, years: number) {
  const r = await cached(cacheKey("seasonality:series", { assetKey, years }), 6 * 60 * MIN, () =>
    seasonalSeries(assetKey, years),
  );
  return r.data;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

async function computeSeasonality(assetKey: string, years: number) {
  const asset = assetByKey(assetKey);
  if (!asset) throw new Error(`Unknown asset ${assetKey}`);

  const range = years <= 5 ? "5y" : years <= 10 ? "10y" : "25y";
  const h = await fetchAssetHistory(asset.key, range, Math.ceil(years * 366));

  const cutoff = new Date(Date.now() - years * 365.25 * 86400_000).toISOString().slice(0, 10);
  const dates: Date[] = [];
  const closes: number[] = [];
  for (let i = 0; i < h.dates.length; i++) {
    if (h.dates[i] < cutoff) continue;
    dates.push(new Date(`${h.dates[i]}T00:00:00Z`));
    closes.push(h.closes[i]);
  }
  if (closes.length < 60) throw new Error(`Insufficient history for ${assetKey}`);

  const returns: number[] = [0];
  for (let i = 1; i < closes.length; i++) {
    returns.push(((closes[i] - closes[i - 1]) / closes[i - 1]) * 100);
  }

  const { path, yearly } = buildSeasonalPath(dates, closes);

  const yearRet = new Map<number, number>();
  for (let i = 0; i < dates.length; i++) {
    const y = dates[i].getUTCFullYear();
    yearRet.set(y, (yearRet.get(y) ?? 0) + returns[i]);
  }
  const annual = [...yearRet.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, value]) => ({
      label: String(year).slice(2),
      value,
    }));

  // --- Average monthly return ---
  const monthBuckets: number[][] = Array.from({ length: 12 }, () => []);
  for (let i = 0; i < dates.length; i++) monthBuckets[dates[i].getUTCMonth()].push(returns[i]);
  const monthly = monthBuckets.map((b, i) => ({
    label: MONTHS[i],
    value: b.length ? b.reduce((a, c) => a + c, 0) : 0,
  }));

  // --- Average weekday return ---
  const dayBuckets: number[][] = Array.from({ length: 5 }, () => []);
  for (let i = 0; i < dates.length; i++) {
    const wd = dates[i].getUTCDay();
    if (wd >= 1 && wd <= 5) dayBuckets[wd - 1].push(returns[i]);
  }
  const weekday = dayBuckets.map((b, i) => ({
    label: WEEKDAYS[i],
    value: b.length ? (b.reduce((a, c) => a + c, 0) / b.length) * 100 : 0,
  }));

  // --- Volatility readings ---
  const abs = returns.slice(1).map(Math.abs);
  const atr = abs.reduce((a, b) => a + b, 0) / abs.length;
  const maxDay = Math.max(...abs);

  return {
    asset: asset.key,
    label: asset.label,
    years,
    path,
    yearly,
    annual,
    monthly,
    weekday,
    atr,
    maxDay,
    observations: closes.length,
  };
}

export const seasonalityRouter = createRouter({
  assets: publicQuery.query(() => ({
    assets: ASSETS.filter((a) => a.bucket !== "stock").map((a) => ({
      key: a.key,
      label: a.label,
      klass: a.klass,
    })),
  })),

  profile: publicQuery.input(Input).query(async ({ input }) => {
    const r = await cached(cacheKey("seasonality:v3", input), 6 * 60 * MIN, () =>
      computeSeasonality(input.asset, Number(input.years)),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  /**
   * Same calendar window traded every year: win rate, return distribution and
   * the excursions sat through along the way.
   */
  window: publicQuery.input(WindowInput).query(async ({ input }) => {
    const years = Number(input.years);
    const r = await cached(cacheKey("seasonality:window", input), 6 * 60 * MIN, async () => {
      const { asset, dates, closes, highs, lows, intraday } = await cachedSeries(input.asset, years);
      const startIdx = dayIndex(input.startMonth, input.startDay);
      const endIdx = dayIndex(input.endMonth, input.endDay);
      return {
        asset: asset.key,
        label: asset.label,
        startIdx,
        endIdx,
        intraday,
        ...backtestWindow({ dates, closes, highs, lows }, startIdx, endIdx, years),
      };
    });
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
