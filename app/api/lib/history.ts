/**
 * Daily price history with a per-asset-class fallback chain.
 *
 * Yahoo Finance is the primary source: it is the only one covering every
 * instrument, but it rate-limits an IP hard once a page requests 30 symbols at
 * once. Since five pages depend on history, each asset class has a key-less
 * second source that is queried when Yahoo declines:
 *
 *   forex        -> Frankfurter (ECB daily reference rates, crosses derived)
 *   equities     -> FRED (SP500, NASDAQCOM, DJIA)
 *   commodities  -> FRED (WTI), LBMA (gold, silver, platinum)
 *   crypto       -> Coinbase public candles
 *
 * Stooq, named as the fallback in the original research, now serves a
 * JavaScript anti-bot challenge and cannot be used.
 */
import { cached, cacheKey, fetchJson, fetchText, mapLimit } from "./http";
import { fetchYahooHistories, fetchYahooOhlcWithMeta, type History, type Ohlc } from "./providers";
import { assetByKey, resolveSymbol, type Asset } from "./assets";
import { aggregateOhlc, TF_SPEC, type Timeframe } from "./timeframes";

// ---------- Frankfurter (FX) ----------

type FrankfurterSeries = {
  rates: Record<string, Record<string, number>>;
};

const FX_CACHE_SYMBOLS = ["EUR", "JPY", "GBP", "CHF", "AUD", "CAD", "NZD"];

/** USD-based daily rates covering `days` back. */
async function frankfurterRates(days: number): Promise<FrankfurterSeries["rates"]> {
  const start = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const raw = await fetchJson<FrankfurterSeries>(
    `https://api.frankfurter.dev/v1/${start}..?base=USD&symbols=${FX_CACHE_SYMBOLS.join(",")}`,
    { timeoutMs: 15000 },
  );
  if (!raw.rates || Object.keys(raw.rates).length === 0) {
    throw new Error("Frankfurter: empty series");
  }
  return raw.rates;
}

/**
 * Derives a cross from USD-based rates.
 * BASEQUOTE = (QUOTE per USD) / (BASE per USD); USD itself is 1.
 */
function crossFromRates(
  rates: FrankfurterSeries["rates"],
  base: string,
  quote: string,
): History | null {
  const dates = Object.keys(rates).sort();
  const out: { dates: string[]; closes: number[] } = { dates: [], closes: [] };

  for (const d of dates) {
    const row = rates[d];
    const b = base === "USD" ? 1 : row[base];
    const q = quote === "USD" ? 1 : row[quote];
    if (b == null || q == null || b === 0) continue;
    out.dates.push(d);
    out.closes.push(q / b);
  }
  return out.closes.length > 1
    ? { symbol: `${base}${quote}`, dates: out.dates, closes: out.closes }
    : null;
}

// ---------- FRED (equities, WTI) ----------

const FRED_FALLBACK: Record<string, string> = {
  SPX: "SP500",
  NDX: "NASDAQCOM",
  DJI: "DJIA",
  WTI: "DCOILWTICO",
};

async function fredHistory(seriesId: string, symbol: string): Promise<History | null> {
  try {
    const csv = await fetchText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${seriesId}`, {
      timeoutMs: 20000,
    });
    const lines = csv.trim().split(/\r?\n/);
    const dates: string[] = [];
    const closes: number[] = [];
    for (let i = 1; i < lines.length; i++) {
      const [date, raw] = lines[i].split(",");
      const v = Number(raw);
      if (!date || !Number.isFinite(v)) continue;
      dates.push(date.trim());
      closes.push(v);
    }
    return closes.length > 1 ? { symbol, dates, closes } : null;
  } catch {
    return null;
  }
}

// ---------- LBMA (precious metals) ----------

/**
 * London bullion benchmark prices. Free daily history going back decades,
 * published as `{ d: "YYYY-MM-DD", v: [USD, GBP, EUR] }`.
 *
 * These are fixing prices rather than futures, so they sit a few dollars away
 * from the Yahoo contract — immaterial for percentage-change and correlation
 * views, which is all the metals feed here.
 */
const LBMA_FEEDS: Record<string, string> = {
  GOLD: "gold_pm",
  SILVER: "silver",
  PLATINUM: "platinum_pm",
};

type LbmaRow = { d?: string; v?: (number | null)[] };

async function lbmaHistory(feed: string, symbol: string): Promise<History | null> {
  try {
    const raw = await fetchJson<LbmaRow[]>(`https://prices.lbma.org.uk/json/${feed}.json`, {
      timeoutMs: 20000,
    });
    if (!Array.isArray(raw)) return null;
    const dates: string[] = [];
    const closes: number[] = [];
    for (const row of raw) {
      const usd = row.v?.[0];
      if (!row.d || typeof usd !== "number") continue;
      dates.push(row.d);
      closes.push(usd);
    }
    return closes.length > 1 ? { symbol, dates, closes } : null;
  } catch {
    return null;
  }
}

// ---------- Coinbase (crypto) ----------

const COINBASE_PRODUCTS: Record<string, string> = {
  BTC: "BTC-USD",
  ETH: "ETH-USD",
  SOL: "SOL-USD",
  XRP: "XRP-USD",
  DOGE: "DOGE-USD",
};

async function coinbaseOhlc(
  product: string,
  symbol: string,
  granularity: number,
): Promise<Ohlc | null> {
  try {
    // [ time, low, high, open, close, volume ], newest first.
    const raw = await fetchJson<number[][]>(
      `https://api.exchange.coinbase.com/products/${product}/candles?granularity=${granularity}`,
      { timeoutMs: 15000 },
    );
    if (!Array.isArray(raw) || raw.length < 2) return null;
    let rows = raw.slice().sort((a, b) => a[0] - b[0]);
    const intraday = granularity < 86400;
    if (intraday) {
      const cutoff = Date.now() / 1000 - 86400;
      rows = rows.filter((r) => r[0] >= cutoff);
      if (rows.length < 2) return null;
    }
    const dates: string[] = [];
    const lows: number[] = [];
    const highs: number[] = [];
    const opens: number[] = [];
    const closes: number[] = [];
    const volumes: number[] = [];
    for (const r of rows) {
      dates.push(
        intraday
          ? new Date(r[0] * 1000).toISOString()
          : new Date(r[0] * 1000).toISOString().slice(0, 10),
      );
      lows.push(r[1]);
      highs.push(r[2]);
      opens.push(r[3]);
      closes.push(r[4]);
      volumes.push(typeof r[5] === "number" && r[5] > 0 ? r[5] : 0);
    }
    return { symbol, dates, closes, highs, lows, opens, volumes };
  } catch {
    return null;
  }
}

async function coinbaseHistory(
  product: string,
  symbol: string,
  granularity: number,
): Promise<History | null> {
  const o = await coinbaseOhlc(product, symbol, granularity);
  return o ? { symbol: o.symbol, dates: o.dates, closes: o.closes } : null;
}

// ---------- Public API ----------

/** Trims a history to the last `days` calendar days. */
export function trimHistory(h: History, days: number): History {
  const cutoff = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const start = h.dates.findIndex((d) => d >= cutoff);
  if (start <= 0) return h;
  return { symbol: h.symbol, dates: h.dates.slice(start), closes: h.closes.slice(start) };
}

function sliceOhlc(o: Ohlc, start: number): Ohlc {
  return {
    symbol: o.symbol,
    dates: o.dates.slice(start),
    closes: o.closes.slice(start),
    highs: o.highs.slice(start),
    lows: o.lows.slice(start),
    opens: o.opens.slice(start),
    volumes: o.volumes.slice(start),
  };
}

/**
 * Trims OHLC to the last `days` calendar days (daily bars) or rolling window
 * (intraday ISO timestamps). `now` is injectable so tests do not mock the clock.
 */
export function trimOhlc(o: Ohlc, days: number, now: number = Date.now()): Ohlc {
  const iso = new Date(now - days * 86400_000).toISOString();
  const cutoff = o.dates.some((d) => d.includes("T")) ? iso : iso.slice(0, 10);
  const start = o.dates.findIndex((d) => d >= cutoff);
  if (start <= 0) return o;
  return sliceOhlc(o, start);
}

/**
 * ponytail: `source` provenance stops at this type. `History` and `AssetSeries`
 * (api/routers/assets.ts) don't carry it, so multi-asset pages (correlation,
 * seasonality, StatLab, pairs, the volatility panel) can't tell a real Yahoo
 * line from an ECB/LBMA/FRED fallback — a structural blind spot, not a display
 * bug. Exit path: thread `source` through `History` -> `AssetSeries` and surface
 * it per series the way the chart StatusBar already flags `synthetic`.
 */
export type AssetOhlc = Ohlc & {
  key: string;
  source: "yahoo" | "coinbase" | "synthetic";
  /** False when O/H/L come from closes — draw a line, not candles. */
  candles: boolean;
  /** False when source publishes no volume — hide panel, grey OBV/VWAP. */
  volume: boolean;
  /** IANA timezone reported by the exchange (Yahoo meta). */
  tz: string;
  /** Yahoo-recommended decimal places; fall back to heuristics if absent. */
  priceHint: number | null;
};

/** Close-only series promoted to OHLC: every price equals the close, no volume. */
export function toSyntheticOhlc(h: History, key: string): AssetOhlc {
  return {
    key,
    symbol: h.symbol,
    dates: h.dates,
    closes: h.closes,
    highs: h.closes.slice(),
    lows: h.closes.slice(),
    opens: h.closes.slice(),
    volumes: h.closes.map(() => 0),
    source: "synthetic",
    candles: false,
    volume: false,
    tz: "UTC",
    priceHint: null,
  };
}

function withCaps(
  o: Ohlc,
  key: string,
  source: "yahoo" | "coinbase",
  tz?: string,
  priceHint?: number,
): AssetOhlc {
  return {
    ...o,
    key,
    source,
    candles: true,
    volume: source === "coinbase" || o.volumes.some((v) => v > 0),
    tz: tz ?? "UTC",
    priceHint: priceHint ?? null,
  };
}

/**
 * Single-asset OHLCV for a specific trading timeframe.
 *
 * Crypto: Coinbase candles (real volume) then Yahoo. Everything else: Yahoo
 * v8 first; when it declines, close-only history is synthesised so the chart
 * can still draw a line — never candles whose body is a single point.
 * Synthetic fallback is only used for daily/weekly/monthly timeframes because
 * all fallback sources are end-of-day.
 */
export async function fetchAssetOhlc(key: string, tf: Timeframe): Promise<AssetOhlc> {
  const asset = resolveSymbol(key);
  const spec = TF_SPEC[tf];

  const finish = (o: Ohlc, source: "yahoo" | "coinbase", tz?: string, priceHint?: number) => {
    const aggregated = spec.aggregate > 1 ? aggregateOhlc(o, spec.aggregate) : o;
    return withCaps(aggregated, asset.key, source, tz, priceHint);
  };

  if (asset.klass === "crypto" && spec.coinbaseGranularity != null) {
    const product = COINBASE_PRODUCTS[asset.key];
    const cb = product ? await coinbaseOhlc(product, asset.symbol, spec.coinbaseGranularity) : null;
    if (cb) return finish(cb, "coinbase");
  }

  const y = await fetchYahooOhlcWithMeta(asset.symbol, spec.yahooRange, spec.yahooInterval);
  if (y.ohlc) return finish(y.ohlc, "yahoo", y.tz, y.priceHint);

  if (spec.intraday) {
    throw new Error(`No history available for ${key} at ${tf}`);
  }

  // Daily fallback chain only works for catalogue keys.
  const catalogueAsset = assetByKey(key);
  if (!catalogueAsset) {
    throw new Error(`No history available for ${key} at ${tf}`);
  }
  const days = tf === "1M" ? 365 * 20 : tf === "1W" ? 365 * 10 : 365 * 5;
  const h = await fetchAssetHistory(key, spec.yahooRange, days, false);
  return toSyntheticOhlc(h, key);
}

async function fallbackFor(
  asset: Asset,
  fxRates?: FrankfurterSeries["rates"],
  granularity = 86400,
): Promise<History | null> {
  if (asset.klass === "crypto") {
    const product = COINBASE_PRODUCTS[asset.key];
    return product ? coinbaseHistory(product, asset.symbol, granularity) : null;
  }

  /**
   * Only Coinbase publishes intraday bars without a key. Every other fallback
   * is end-of-day, so for a 24h window there is nothing to substitute when
   * Yahoo declines — better an omitted series than a daily line labelled 24h.
   */
  if (granularity < 86400) return null;

  if (asset.klass === "forex" && fxRates) {
    return crossFromRates(fxRates, asset.key.slice(0, 3), asset.key.slice(3, 6));
  }
  const metal = LBMA_FEEDS[asset.key];
  if (metal) return lbmaHistory(metal, asset.symbol);

  const series = FRED_FALLBACK[asset.key];
  return series ? fredHistory(series, asset.symbol) : null;
}

/**
 * History for many assets at once, with fallbacks.
 *
 * Yahoo is tried first at low concurrency; whatever it declines is filled from
 * the class-specific source. The FX fallback is fetched once for all pairs.
 */
export async function fetchHistories(
  keys: string[],
  range: string,
  days: number,
  intraday = false,
): Promise<Record<string, History | null>> {
  const assets = keys
    .map((k) => assetByKey(k))
    .filter((a): a is Asset => a != null);

  // 15-minute bars give ~96 points across a session — enough shape without
  // flooding the chart.
  const interval = intraday ? "15m" : "1d";

  /**
   * Crypto trades around the clock and Coinbase is the better intraday source
   * for it: its candles are a rolling 24h, where Yahoo's `1d` range restarts at
   * midnight UTC and so leaves the panel nearly empty in the early hours.
   * Taking it first also keeps five symbols out of the Yahoo batch.
   */
  const result: Record<string, History | null> = {};
  const viaYahoo = intraday
    ? assets.filter((a) => a.klass !== "crypto")
    : assets;

  const primary = await fetchYahooHistories(
    viaYahoo.map((a) => a.symbol),
    range,
    interval,
  );
  for (const asset of viaYahoo) result[asset.key] = primary[asset.symbol] ?? null;

  const missing = assets.filter((a) => result[a.key] == null);
  if (missing.length === 0) return result;

  // One Frankfurter call covers every missing FX pair.
  let fxRates: FrankfurterSeries["rates"] | undefined;
  if (!intraday && missing.some((a) => a.klass === "forex")) {
    try {
      fxRates = await frankfurterRates(Math.max(days + 10, 40));
    } catch {
      fxRates = undefined;
    }
  }

  const filled = await mapLimit(missing, 4, async (asset) => {
    const granularity = asset.klass === "crypto" && intraday ? 900 : 86400;
    const h = await fallbackFor(asset, fxRates, granularity);
    return [asset.key, h && !intraday ? trimHistory(h, days) : h] as const;
  });

  for (const [key, h] of filled) result[key] = h;
  return result;
}

const HISTORIES_TTL_MS = 30 * 60_000;

/**
 * `fetchHistories` behind the shared TTL cache. New routers use this so a
 * second page that needs the same keys pays zero Yahoo. Existing routers
 * that already call `fetchHistories` are left as they are.
 */
export async function cachedHistories(
  keys: string[],
  range: string,
  days: number,
  intraday = false,
  ttlMs = HISTORIES_TTL_MS,
) {
  return cached(
    cacheKey("histories:v1", { keys: [...keys].sort(), range, days, intraday }),
    ttlMs,
    () => fetchHistories(keys, range, days, intraday),
  );
}

/** History for a single asset, with the same fallback chain. */
export async function fetchAssetHistory(
  key: string,
  range: string,
  days: number,
  intraday = false,
): Promise<History> {
  const map = await fetchHistories([key], range, days, intraday);
  const h = map[key];
  if (!h) throw new Error(`No history available for ${key}`);
  return h;
}

/**
 * Resamples several time series onto the union of all their timestamps,
 * carrying each series' last known value across a gap in its own bars and
 * holding flat at its own first value before that first bar.
 *
 * Needed wherever multiple instruments must share one x-axis but don't share
 * a trading calendar or bar count — the CAC's 07:00-15:30 session next to the
 * Dow's 13:30-20:00 one, or an FX pair with no tick in a quiet 15-minute slot.
 * Without this, series are compared index-to-index rather than time-to-time,
 * which silently pairs unrelated instants together.
 */
export function alignOnAxis<K extends string>(
  series: { key: K; dates: string[]; values: number[] }[],
): { axis: string[]; aligned: Record<K, number[]> } {
  const axis = [...new Set(series.flatMap((s) => s.dates))].sort();
  const aligned = {} as Record<K, number[]>;
  for (const { key, dates, values } of series) {
    const at = new Map(dates.map((d, i) => [d, values[i]]));
    let carried = values[0];
    aligned[key] = axis.map((d) => {
      const v = at.get(d);
      if (v != null) carried = v;
      return carried;
    });
  }
  return { axis, aligned };
}
