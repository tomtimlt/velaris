/**
 * Market data router — real data only, no mocks.
 * FX: Frankfurter (ECB). Indices/commodities: Yahoo v8 with FX fallback.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { alignOnAxis } from "../lib/history";
import {
  G10,
  fetchFxTimeSeries,
  fetchYahooHistories,
  type G10Currency,
} from "../lib/providers";
import { MACRO_DRIVERS, MACRO_SCENARIOS, EDITORIAL_UPDATED_AT } from "../lib/editorial";
import { riskFromFx, riskFromYahoo, riskSparkline } from "../lib/risk-sentiment";

const MIN = 60_000;

// ---------- Currency strength ----------

const StrengthRange = z.enum(["24H", "7D", "30D", "1Y"]);
type StrengthRangeT = z.infer<typeof StrengthRange>;

const StrengthInput = z.object({ range: StrengthRange.default("7D") });

export type StrengthSeries = {
  currency: G10Currency;
  changePct: number; // basket-relative move over the window, in %
  points: { date: string; value: number }[]; // rebased to 0 at window start
};

type StrengthResult = {
  series: StrengthSeries[];
  windowDays: number;
  intraday: boolean;
};

/**
 * Turns per-date "units of currency per 1 USD" rates into basket-relative
 * strength: each currency's log-return vs USD, re-centered so the 8 add to a
 * basket average of 0 — a currency is only "strong" relative to the others,
 * not in absolute terms. Shared by the daily (Frankfurter) and intraday
 * (Yahoo) computations below, which differ only in where the rates come from.
 */
function basketStrength(
  dates: string[],
  rateAt: (date: string, currency: G10Currency) => number,
): { date: string; ret: Record<G10Currency, number> }[] {
  const t0 = dates[0];
  return dates.map((d) => {
    const ret = {} as Record<G10Currency, number>;
    let sumOthers = 0;
    for (const c of G10) {
      if (c === "USD") continue;
      ret[c] = -Math.log(rateAt(d, c) / rateAt(t0, c));
      sumOthers += ret[c];
    }
    ret.USD = -sumOthers / (G10.length - 1); // USD vs basket
    const mean = Object.values(ret).reduce((a, b) => a + b, 0) / G10.length;
    for (const c of G10) ret[c] = (ret[c] - mean) * 100;
    return { date: d, ret };
  });
}

function seriesFromBasket(perDate: { date: string; ret: Record<G10Currency, number> }[]): StrengthSeries[] {
  return G10.map((c) => ({
    currency: c,
    changePct: perDate[perDate.length - 1].ret[c],
    points: perDate.map((p) => ({ date: p.date, value: p.ret[c] })),
  })).sort((a, b) => b.changePct - a.changePct);
}

/** Calendar days to fetch from Frankfurter per range, buffered for weekends/holidays. */
const DAILY_WINDOW: Record<Exclude<StrengthRangeT, "24H">, number> = {
  "7D": 7,
  "30D": 30,
  "1Y": 365,
};

async function computeFxStrengthDaily(range: Exclude<StrengthRangeT, "24H">): Promise<StrengthResult> {
  const days = DAILY_WINDOW[range];
  const { dates: allDates, rates } = await fetchFxTimeSeries(Math.ceil(days * 1.5) + 5);
  const cutoff = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const dates = allDates.filter((d) => d >= cutoff);
  if (dates.length < 2) throw new Error("Frankfurter: insufficient history");

  const perDate = basketStrength(dates, (d, c) => rates[d][c]);
  return { series: seriesFromBasket(perDate), windowDays: dates.length, intraday: false };
}

/**
 * Yahoo symbols already used for the same 7 crosses in Asset Overview
 * (`api/lib/assets.ts`'s `FX_PAIRS`), so their direction is known-good: a
 * quote of "USD per 1 ccy" needs inverting to match Frankfurter's "ccy per 1
 * USD" convention, a quote already in that form does not.
 */
const G10_YAHOO: { currency: Exclude<G10Currency, "USD">; symbol: string; invert: boolean }[] = [
  { currency: "EUR", symbol: "EURUSD=X", invert: true },
  { currency: "GBP", symbol: "GBPUSD=X", invert: true },
  { currency: "AUD", symbol: "AUDUSD=X", invert: true },
  { currency: "NZD", symbol: "NZDUSD=X", invert: true },
  { currency: "JPY", symbol: "USDJPY=X", invert: false },
  { currency: "CHF", symbol: "USDCHF=X", invert: false },
  { currency: "CAD", symbol: "USDCAD=X", invert: false },
];

async function computeFxStrengthIntraday(): Promise<StrengthResult> {
  const histories = await fetchYahooHistories(
    G10_YAHOO.map((g) => g.symbol),
    "5d", // trimmed to the last 24h below; Yahoo's own "1d" range can come back empty outside market hours
    "15m",
  );

  const cutoff = new Date(Date.now() - 86400_000).toISOString();
  const perCurrency = G10_YAHOO.map((g) => {
    const h = histories[g.symbol];
    if (!h) return null;
    const start = h.dates.findIndex((d) => d >= cutoff);
    const dates = start === -1 ? h.dates : h.dates.slice(start);
    const closes = start === -1 ? h.closes : h.closes.slice(start);
    if (closes.length < 2) return null;
    const values = g.invert ? closes.map((v) => 1 / v) : closes;
    return { key: g.currency, dates, values };
  }).filter(
    (x): x is { key: Exclude<G10Currency, "USD">; dates: string[]; values: number[] } => x != null,
  );

  if (perCurrency.length < G10_YAHOO.length) {
    throw new Error("Yahoo: incomplete G10 intraday coverage");
  }

  // Reshaped into the same `rates[date][currency]` lookup Frankfurter
  // provides, so the daily and intraday paths share one `basketStrength` call.
  const { axis, aligned } = alignOnAxis(perCurrency);
  const rates: Record<string, Record<G10Currency, number>> = {};
  axis.forEach((d, i) => {
    const row = {} as Record<G10Currency, number>;
    for (const g of G10_YAHOO) row[g.currency] = aligned[g.currency][i];
    rates[d] = row;
  });

  const perDate = basketStrength(axis, (d, c) => rates[d][c]);
  return { series: seriesFromBasket(perDate), windowDays: 1, intraday: true };
}

function computeFxStrength(range: StrengthRangeT): Promise<StrengthResult> {
  return range === "24H" ? computeFxStrengthIntraday() : computeFxStrengthDaily(range);
}

// ---------- News ----------

type NewsItem = { title: string; url: string; ts: string; urgent: boolean };

const NEWS_FEEDS = [
  "https://www.cnbc.com/id/100003114/device/rss/rss.html",
  "https://feeds.marketwatch.com/marketwatch/topstories/",
];

const URGENT_RE =
  /\b(breaking|urgent|fed|ecb|cpi|inflation|payrolls|strike|attack|ceasefire|default|crash)\b/i;

function parseRss(xml: string, limit: number): NewsItem[] {
  const items: NewsItem[] = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/g;
  let m: RegExpExecArray | null;
  while ((m = itemRe.exec(xml)) && items.length < limit) {
    const block = m[1];
    const title =
      /<title><!\[CDATA\[(.*?)\]\]><\/title>/.exec(block)?.[1] ??
      /<title>(.*?)<\/title>/.exec(block)?.[1];
    const link = /<link>(.*?)<\/link>/.exec(block)?.[1] ?? "#";
    const pub = /<pubDate>(.*?)<\/pubDate>/.exec(block)?.[1];
    if (!title) continue;
    const clean = title.replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').trim();
    items.push({
      title: clean,
      url: link.trim(),
      ts: pub ? new Date(pub).toISOString() : new Date().toISOString(),
      urgent: URGENT_RE.test(clean),
    });
  }
  return items;
}

const FALLBACK_NEWS: NewsItem[] = [
  { title: "News feed temporarily unavailable — market data panels remain live", url: "#", ts: new Date().toISOString(), urgent: false },
];

async function fetchNews(): Promise<NewsItem[]> {
  for (const feed of NEWS_FEEDS) {
    try {
      const res = await fetch(feed, {
        signal: AbortSignal.timeout(5000),
        headers: { "User-Agent": "Mozilla/5.0" },
      });
      if (!res.ok) continue;
      const items = parseRss(await res.text(), 20);
      if (items.length >= 5) return items;
    } catch {
      // try next feed
    }
  }
  return FALLBACK_NEWS;
}

// ---------- Router ----------

export const marketRouter = createRouter({
  /** G10 currency strength, basket-relative, over a selectable window. */
  fxStrength: publicQuery.input(StrengthInput).query(async ({ input }) => {
    // Same rationale as assets.overview: the cache TTL is what actually
    // rations Yahoo for the 24H view, and 15-minute bars don't need polling
    // more often than every 3.
    const ttl = input.range === "24H" ? 3 * MIN : 15 * MIN;
    const r = await cached(cacheKey("market:fxStrength:v2", input), ttl, () =>
      computeFxStrength(input.range),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  /** Risk sentiment 0-100 + components + 30d sparkline. */
  riskSentiment: publicQuery.query(async () => {
    const spark = await cached("riskSpark", 15 * MIN, riskSparkline);
    try {
      const r = await cached("riskYahoo", MIN, riskFromYahoo);
      return {
        score: r.data.score,
        components: r.data.components,
        spark: spark.data,
        method: "composite" as const,
        stale: r.stale || spark.stale,
        updatedAt: r.updatedAt,
      };
    } catch {
      const fx = await cached("riskFx", 5 * MIN, riskFromFx);
      return {
        score: fx.data.score,
        components: fx.data.components,
        spark: spark.data,
        method: "fx-basket" as const,
        stale: fx.stale || spark.stale,
        updatedAt: fx.updatedAt,
      };
    }
  }),

  /** Editorial macro drivers + scenarios. */
  editorial: publicQuery.query(() => ({
    drivers: MACRO_DRIVERS,
    scenarios: MACRO_SCENARIOS,
    updatedAt: EDITORIAL_UPDATED_AT,
  })),

  /** News headlines for the ticker. */
  news: publicQuery.query(async () => {
    const r = await cached("news", 5 * MIN, fetchNews);
    return { items: r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

});
