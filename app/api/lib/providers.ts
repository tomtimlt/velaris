/**
 * Market data providers — free, key-less sources.
 * Primary: Frankfurter (ECB reference FX rates) + Yahoo Finance v8 chart API.
 * Every function throws on failure; callers wrap with cache/stale fallback.
 */
import { fetchJson, mapLimit, withRetry } from "./http";

export const G10 = ["USD", "EUR", "JPY", "GBP", "CHF", "AUD", "CAD", "NZD"] as const;
export type G10Currency = (typeof G10)[number];

// ---------- Frankfurter (ECB) ----------

type FrankfurterTimeSeries = {
  amount: number;
  base: string;
  start_date: string;
  end_date: string;
  rates: Record<string, Record<string, number>>;
};

function isoDaysAgo(n: number): string {
  const d = new Date(Date.now() - n * 86400_000);
  return d.toISOString().slice(0, 10);
}

/** Daily USD-based rates for the G10 over the last `days` calendar days. */
export async function fetchFxTimeSeries(days = 14): Promise<{
  dates: string[];
  // rates[date][ccy] = units of ccy per 1 USD (USD itself = 1)
  rates: Record<string, Record<G10Currency, number>>;
}> {
  const symbols = G10.filter((c) => c !== "USD").join(",");
  const url = `https://api.frankfurter.dev/v1/${isoDaysAgo(days)}..?base=USD&symbols=${symbols}`;
  const raw = await fetchJson<FrankfurterTimeSeries>(url);
  const dates = Object.keys(raw.rates).sort();
  const rates: Record<string, Record<G10Currency, number>> = {};
  for (const d of dates) {
    rates[d] = { USD: 1, ...(raw.rates[d] as Record<string, number>) } as Record<
      G10Currency,
      number
    >;
  }
  return { dates, rates };
}

// ---------- Yahoo Finance (v7 spark / v8 chart) ----------

/**
 * The `{ meta, timestamp, indicators }` block. The v8 chart endpoint returns
 * one of these per call and the v7 spark endpoint returns one per symbol in a
 * batch, in exactly the same shape — so both share a parser.
 */
type YahooChartResult = {
  meta?: {
    regularMarketPrice?: number;
    previousClose?: number;
    symbol?: string;
    priceHint?: number;
    exchangeTimezoneName?: string;
    dataGranularity?: string;
  };
  timestamp?: number[];
  indicators?: { quote?: Array<{ close?: Array<number | null> }> };
};

type YahooSparkResponse = {
  spark?: { result?: Array<{ symbol?: string; response?: YahooChartResult[] }> };
};

export type Quote = {
  symbol: string;
  price: number;
  prevClose: number;
  changePct: number; // vs prevClose, in %
  spark: number[]; // recent closes (oldest → newest)
};

export type History = {
  symbol: string;
  /** ISO dates, oldest → newest. */
  dates: string[];
  /** Closes aligned with `dates`; gaps are forward-filled. */
  closes: number[];
};

/**
 * Yahoo emits nulls for holidays inside an otherwise valid series; those are
 * forward-filled so every consumer can assume aligned, gap-free arrays.
 * Returns null when fewer than two real prints survive.
 */
function historyFrom(
  result: YahooChartResult,
  symbol: string,
  interval: string,
): History | null {
  const stamps = result.timestamp ?? [];
  const rawCloses = result.indicators?.quote?.[0]?.close ?? [];
  const dates: string[] = [];
  const closes: number[] = [];
  let last: number | null = null;
  // Intraday bars need the time of day; daily/weekly/monthly ones are keyed by
  // date so they can be aligned across sources.
  const intraday = !["1d", "1wk", "1mo"].includes(interval);

  for (let i = 0; i < stamps.length; i++) {
    const v = rawCloses[i];
    const value: number | null = typeof v === "number" ? v : last;
    if (value == null) continue; // leading nulls before the first real print
    last = value;
    const iso = new Date(stamps[i] * 1000).toISOString();
    dates.push(intraday ? iso : iso.slice(0, 10));
    closes.push(value);
  }

  return closes.length < 2 ? null : { symbol, dates, closes };
}

/** The v7 spark endpoint refuses more than 20 symbols in one call. */
const SPARK_MAX_SYMBOLS = 20;

/**
 * Batched fetch — one request per 20 symbols, which is the whole point.
 *
 * Asking symbol by symbol trips Yahoo's burst limiter well before a class is
 * covered (28 FX pairs alone), and it signals that with a 200 carrying the
 * body "Too Many Requests" rather than a 429, so a whole class would fail at
 * once for no visible reason. Batching takes Asset Overview from ~41 requests
 * a refresh down to four.
 */
async function fetchSparkResults(
  symbols: string[],
  range: string,
  interval: string,
): Promise<Map<string, YahooChartResult>> {
  const chunks: string[][] = [];
  for (let i = 0; i < symbols.length; i += SPARK_MAX_SYMBOLS) {
    chunks.push(symbols.slice(i, i + SPARK_MAX_SYMBOLS));
  }

  const out = new Map<string, YahooChartResult>();
  await mapLimit(chunks, 2, async (chunk) => {
    const url =
      "https://query1.finance.yahoo.com/v7/finance/spark?symbols=" +
      `${chunk.map(encodeURIComponent).join(",")}&range=${range}&interval=${interval}`;
    try {
      const raw = await withRetry(
        () => fetchJson<YahooSparkResponse>(url, { timeoutMs: 20000 }),
        { attempts: 3, baseMs: 700 },
      );
      for (const entry of raw.spark?.result ?? []) {
        const result = entry.response?.[0];
        const symbol = entry.symbol ?? result?.meta?.symbol;
        if (symbol && result) out.set(symbol, result);
      }
    } catch {
      // Chunk left absent; the caller's per-class fallback fills what it can.
    }
  });
  return out;
}

/** Batched history — symbols Yahoo declined come back as null. */
export async function fetchYahooHistories(
  symbols: string[],
  range = "1y",
  interval = "1d",
): Promise<Record<string, History | null>> {
  const results = await fetchSparkResults(symbols, range, interval);
  const out: Record<string, History | null> = {};
  for (const s of symbols) {
    const result = results.get(s);
    out[s] = result ? historyFrom(result, s, interval) : null;
  }
  return out;
}

/** Batched quotes — individual failures become nulls (caller decides fallback). */
export async function fetchYahooQuotes(
  symbols: string[],
): Promise<Record<string, Quote | null>> {
  const results = await fetchSparkResults(symbols, "1mo", "1d");
  const out: Record<string, Quote | null> = {};

  for (const s of symbols) {
    const result = results.get(s);
    const h = result ? historyFrom(result, s, "1d") : null;
    if (!result || !h) {
      out[s] = null;
      continue;
    }
    const price = result.meta?.regularMarketPrice ?? h.closes[h.closes.length - 1];
    // Spark omits `previousClose`; on a daily series the second-to-last close
    // is that same number.
    const prevClose = result.meta?.previousClose ?? h.closes[h.closes.length - 2];
    out[s] =
      price == null || prevClose == null
        ? null
        : {
            symbol: s,
            price,
            prevClose,
            changePct: ((price - prevClose) / prevClose) * 100,
            spark: h.closes.slice(-30),
          };
  }
  return out;
}

// ---------- Symbol search ----------

export type SymbolHit = {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
};

type YahooSearchQuote = {
  symbol?: string;
  shortname?: string;
  longname?: string;
  quoteType?: string;
  exchDisp?: string;
  typeDisp?: string;
};

type YahooSearchResponse = {
  quotes?: YahooSearchQuote[];
};

/**
 * Free-form symbol lookup against Yahoo Finance.
 *
 * Returns up to 20 instrument matches (equities, FX, futures, crypto, indices,
 * ETFs). Entries without a symbol are filtered out; the name falls back from
 * longname to shortname to symbol.
 */
export async function fetchYahooSearch(q: string): Promise<SymbolHit[]> {
  const url =
    "https://query1.finance.yahoo.com/v1/finance/search" +
    `?q=${encodeURIComponent(q)}` +
    "&quotesCount=20&newsCount=0&listsCount=0&enableFuzzyQuery=false";
  const raw = await withRetry(() => fetchJson<YahooSearchResponse>(url, { timeoutMs: 15000 }), {
    attempts: 3,
    baseMs: 500,
  });
  const quotes = raw.quotes ?? [];
  const out: SymbolHit[] = [];
  for (const q of quotes) {
    const symbol = q.symbol;
    if (!symbol) continue;
    const name = q.longname ?? q.shortname ?? symbol;
    out.push({
      symbol,
      name,
      exchange: q.exchDisp ?? "",
      type: q.typeDisp ?? q.quoteType ?? "Equity",
    });
  }
  return out;
}

/** Daily (or intraday) bars with their extremes and volume. */
export type Ohlc = {
  symbol: string;
  dates: string[];
  closes: number[];
  highs: number[];
  lows: number[];
  opens: number[];
  volumes: number[];
};

/**
 * Single-symbol OHLC from Yahoo's v8 chart endpoint.
 *
 * The batched v7 spark endpoint returns closes only, which is all most panels
 * need. Run-up and drawdown are conventionally measured against intraday
 * extremes, though: a window whose price dipped 3% mid-session and recovered
 * by the close did put the trader 3% under water, and a close-only series
 * cannot see that. Seasonality asks for one instrument at a time, so the
 * unbatched call costs nothing here.
 */
export type YahooOhlcResult = {
  ohlc: Ohlc | null;
  priceHint?: number;
  tz?: string;
};

export async function fetchYahooOhlcWithMeta(
  symbol: string,
  range: string,
  interval = "1d",
): Promise<YahooOhlcResult> {
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?range=${range}&interval=${interval}`;
  try {
    const raw = await withRetry(
      () => fetchJson<{ chart?: { result?: YahooChartResult[] } }>(url, { timeoutMs: 25000 }),
      { attempts: 3, baseMs: 700 },
    );
    const result = raw.chart?.result?.[0];
    const quote = result?.indicators?.quote?.[0] as
      | {
          close?: (number | null)[];
          high?: (number | null)[];
          low?: (number | null)[];
          open?: (number | null)[];
          volume?: (number | null)[];
        }
      | undefined;
    const stamps = result?.timestamp ?? [];
    if (!quote || stamps.length === 0) return { ohlc: null };

    const dates: string[] = [];
    const closes: number[] = [];
    const highs: number[] = [];
    const lows: number[] = [];
    const opens: number[] = [];
    const volumes: number[] = [];
    let last: number | null = null;
    // Same rule as historyFrom: full ISO for intraday so 15-minute candles
    // do not collapse onto one date per day; date-only otherwise so daily
    // series still align across sources.
    const intraday = !["1d", "1wk", "1mo"].includes(interval);

    for (let i = 0; i < stamps.length; i++) {
      const c = quote.close?.[i];
      const value: number | null = typeof c === "number" ? c : last;
      if (value == null) continue; // leading nulls before the first real print
      last = value;
      const h = quote.high?.[i];
      const l = quote.low?.[i];
      const o = quote.open?.[i];
      const v = quote.volume?.[i];
      const iso = new Date(stamps[i] * 1000).toISOString();
      dates.push(intraday ? iso : iso.slice(0, 10));
      closes.push(value);
      // A missing extreme (or open) falls back to the close: a null bar
      // becomes a doji at the last report, volume 0. Skipping the bar
      // would change Seasonality's sample count.
      highs.push(typeof h === "number" ? h : value);
      lows.push(typeof l === "number" ? l : value);
      opens.push(typeof o === "number" ? o : value);
      volumes.push(typeof v === "number" && v > 0 ? v : 0);
    }

    const ohlc = closes.length < 2 ? null : { symbol, dates, closes, highs, lows, opens, volumes };
    return {
      ohlc,
      priceHint: result?.meta?.priceHint,
      tz: result?.meta?.exchangeTimezoneName,
    };
  } catch {
    return { ohlc: null };
  }
}

export async function fetchYahooOhlc(
  symbol: string,
  range: string,
  interval = "1d",
): Promise<Ohlc | null> {
  const r = await fetchYahooOhlcWithMeta(symbol, range, interval);
  return r.ohlc;
}
