/**
 * Positioning — COT, DMX and the Direction Overview roll-up.
 *
 * COT is the CFTC report as published.
 *
 * DMX is pair-level retail positioning from MyFXBook Community Outlook
 * (long/short lots of connected accounts). Price momentum stays as a
 * diagnostic on the DMX page, not mixed into the long/short split. When
 * MyFXBook is down, DMX falls back to the previous COT-leg + momentum
 * composite so the page does not go dark.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { fetchAssetHistory, fetchHistories } from "../lib/history";
import { assetsOf } from "../lib/assets";
import { COT_CONTRACTS, deriveUsdSeries, fetchCotHistory, type CotSeries } from "../lib/cot";
import { computeCotOverview, type CotYears } from "../lib/cotOverview";
import {
  fetchCommunityOutlook,
  historyOf,
  lookupSymbol,
  type OutlookBook,
} from "../lib/myfxbook";

const MIN = 60_000;

const CotInput = z.object({ contract: z.string().default("EUR") });
const CotOverviewInput = z.object({
  years: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5)]).default(5),
});
const DmxInput = z.object({ pair: z.string().default("AUDCHF") });

/** Currencies with a COT leg, so a pair can be decomposed. */
const CCY_LEGS = ["USD", "EUR", "JPY", "GBP", "CHF", "CAD", "AUD", "NZD"];

/** Pairs we can show on DMX: catalogue FX plus metals MyFXBook covers. */
const DMX_FALLBACK = [
  ...assetsOf("forex")
    .map((a) => a.key)
    .filter((p) => CCY_LEGS.includes(p.slice(0, 3)) && CCY_LEGS.includes(p.slice(3, 6))),
  "GOLD",
  "SILVER",
];

async function liveDmxPairs(): Promise<string[]> {
  try {
    const book = await fetchCommunityOutlook();
    const names = [...new Set(book.symbols.map((s) => s.name))].sort();
    if (names.length > 0) return names;
  } catch {
    /* catalogue fallback */
  }
  return DMX_FALLBACK;
}

export type DmxMethod = "myfxbook" | "cot-momentum";

async function allCotSeries(): Promise<CotSeries[]> {
  const series = await fetchCotHistory(Object.keys(COT_CONTRACTS), 60);
  const usd = deriveUsdSeries(series);
  return usd ? [usd, ...series] : series;
}

/** Latest long share for a key, 50 when unknown. */
function latestLongPct(series: CotSeries[], key: string): number {
  const s = series.find((x) => x.key === key);
  const p = s?.points[s.points.length - 1];
  return p ? p.longPct : 50;
}

// ---------- COT ----------

async function computeCot(key: string) {
  const series = await allCotSeries();
  const found = series.find((s) => s.key === key);
  if (!found) throw new Error(`No COT data for ${key}`);

  const last = found.points[found.points.length - 1];
  return {
    key,
    contract: found.contract,
    long: last.longPct,
    short: 100 - last.longPct,
    reportDate: last.date,
    evolution: found.points.map((p) => ({
      date: p.date,
      long: p.longPct,
      short: 100 - p.longPct,
    })),
  };
}

// ---------- DMX ----------

/**
 * Momentum score in [-1, 1]: the pair's move over the last 20 sessions,
 * scaled by its own realised volatility so pairs are comparable.
 */
function momentumScore(closes: number[]): number {
  if (closes.length < 21) return 0;
  const window = closes.slice(-21);
  const change = (window[window.length - 1] - window[0]) / window[0];
  let sumsq = 0;
  for (let i = 1; i < window.length; i++) {
    const r = (window[i] - window[i - 1]) / window[i - 1];
    sumsq += r * r;
  }
  const vol = Math.sqrt(sumsq / (window.length - 1)) * Math.sqrt(20);
  if (vol === 0) return 0;
  return Math.max(-1, Math.min(1, change / (vol * 2)));
}

const POSITIONING_WEIGHT = 0.6;
const MOMENTUM_WEIGHT = 0.4;

function dmxFromBook(
  pair: string,
  book: OutlookBook,
  mom: number,
): {
  pair: string;
  long: number;
  short: number;
  positioningBias: number;
  momentum: number;
  evolution: { date: string; long: number; short: number }[];
  method: DmxMethod;
  longLots: number;
  shortLots: number;
  longPositions: number;
  shortPositions: number;
} | null {
  const row = lookupSymbol(book, pair);
  if (!row) return null;
  const long = row.longPct;
  const hist = historyOf(book.history, pair);
  const evolution = (hist.length > 0 ? hist : [{ date: new Date().toISOString().slice(0, 10), longPct: long }]).map(
    (p) => ({ date: p.date, long: p.longPct, short: 100 - p.longPct }),
  );
  return {
    pair,
    long,
    short: 100 - long,
    positioningBias: long,
    momentum: mom,
    evolution,
    method: "myfxbook",
    longLots: row.longVolume,
    shortLots: row.shortVolume,
    longPositions: row.longPositions,
    shortPositions: row.shortPositions,
  };
}

async function computeDmxFromCot(pair: string) {
  const [baseCcy, quoteCcy] = [pair.slice(0, 3), pair.slice(3, 6)];

  const [series, history] = await Promise.all([
    allCotSeries(),
    fetchAssetHistory(pair, "2y", 420),
  ]);

  const baseLeg = series.find((s) => s.key === baseCcy);
  const quoteLeg = series.find((s) => s.key === quoteCcy);
  if (!baseLeg || !quoteLeg) throw new Error(`Missing COT leg for ${pair}`);

  /** Long share of the cross implied by the two legs, centred on 50. */
  const legBias = (baseLong: number, quoteLong: number) =>
    50 + (baseLong - quoteLong) / 2;

  const evolution: { date: string; long: number; short: number }[] = [];
  for (const point of baseLeg.points) {
    const quotePoint = quoteLeg.points.find((p) => p.date === point.date);
    if (!quotePoint) continue;
    const upTo = history.dates.findIndex((d) => d > point.date);
    const closes = history.closes.slice(0, upTo === -1 ? undefined : upTo);
    const mom = momentumScore(closes);
    const bias = legBias(point.longPct, quotePoint.longPct);
    const long = Math.max(
      1,
      Math.min(99, bias * POSITIONING_WEIGHT + (50 + mom * 50) * MOMENTUM_WEIGHT),
    );
    evolution.push({ date: point.date, long, short: 100 - long });
  }
  if (evolution.length === 0) throw new Error(`No overlapping COT dates for ${pair}`);

  const bias = legBias(latestLongPct(series, baseCcy), latestLongPct(series, quoteCcy));
  const mom = momentumScore(history.closes);
  const long = Math.max(
    1,
    Math.min(99, bias * POSITIONING_WEIGHT + (50 + mom * 50) * MOMENTUM_WEIGHT),
  );

  return {
    pair,
    long,
    short: 100 - long,
    positioningBias: bias,
    momentum: mom,
    evolution,
    method: "cot-momentum" as const,
    longLots: null,
    shortLots: null,
    longPositions: null,
    shortPositions: null,
  };
}

async function computeDmx(pair: string) {
  const history = await fetchAssetHistory(pair, "2y", 420).catch(() => null);
  const mom = history ? momentumScore(history.closes) : 0;

  try {
    const fromBook = dmxFromBook(pair, await fetchCommunityOutlook(), mom);
    if (fromBook) return fromBook;
  } catch {
    /* COT-momentum fallback below */
  }

  if (pair === "GOLD" || pair === "SILVER" || pair.length !== 6) {
    throw new Error(`No MyFXBook outlook for ${pair}`);
  }
  if (!CCY_LEGS.includes(pair.slice(0, 3)) || !CCY_LEGS.includes(pair.slice(3, 6))) {
    throw new Error(`Unsupported pair ${pair}`);
  }
  return computeDmxFromCot(pair);
}

// ---------- Direction Overview ----------

async function dmxRowsFromCot(series: CotSeries[]) {
  const pairs = DMX_FALLBACK.filter((p) => p.length === 6);
  const histories = await fetchHistories(pairs, "6mo", 190);
  return pairs
    .map((pair) => {
      const h = histories[pair];
      const bias =
        50 + (latestLongPct(series, pair.slice(0, 3)) - latestLongPct(series, pair.slice(3, 6))) / 2;
      const mom = h ? momentumScore(h.closes) : 0;
      const long = Math.max(
        1,
        Math.min(99, bias * POSITIONING_WEIGHT + (50 + mom * 50) * MOMENTUM_WEIGHT),
      );
      const history = h
        ? Array.from({ length: 26 }, (_, i) => {
            const cut = h.closes.length - (25 - i) * 5;
            return cut > 21
              ? Math.max(
                  1,
                  Math.min(
                    99,
                    bias * POSITIONING_WEIGHT + (50 + momentumScore(h.closes.slice(0, cut)) * 50) * MOMENTUM_WEIGHT,
                  ),
                )
              : long;
          })
        : [long];
      return { key: pair, long, short: 100 - long, history };
    })
    .sort((a, b) => a.long - b.long);
}

function dmxRowsFromBook(book: OutlookBook) {
  return book.symbols
    .map((row) => {
      const hist = historyOf(book.history, row.name).map((p) => p.longPct);
      const long = row.longPct;
      const history = hist.length > 0 ? hist.slice(-26) : [long];
      return { key: row.name, long, short: 100 - long, history };
    })
    .sort((a, b) => a.long - b.long);
}

async function computeDirection() {
  const series = await allCotSeries();

  const cot = series
    .map((s) => {
      const last = s.points[s.points.length - 1];
      return {
        key: s.key,
        long: last.longPct,
        short: 100 - last.longPct,
        history: s.points.slice(-26).map((p) => p.longPct),
      };
    })
    .sort((a, b) => a.long - b.long);

  let dmx;
  let dmxSource: DmxMethod = "cot-momentum";
  try {
    const book = await fetchCommunityOutlook();
    const rows = dmxRowsFromBook(book);
    if (rows.length > 0) {
      dmx = rows;
      dmxSource = "myfxbook";
    } else {
      dmx = await dmxRowsFromCot(series);
    }
  } catch {
    dmx = await dmxRowsFromCot(series);
  }

  return { cot, dmx, dmxSource };
}

export const positioningRouter = createRouter({
  contracts: publicQuery.query(async () => ({
    cot: ["USD", ...Object.keys(COT_CONTRACTS)],
    dmx: await liveDmxPairs(),
  })),

  cot: publicQuery.input(CotInput).query(async ({ input }) => {
    const r = await cached(cacheKey("pos:cot", input), 6 * 60 * MIN, () => computeCot(input.contract));
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  cotOverview: publicQuery.input(CotOverviewInput).query(async ({ input }) => {
    const years = input.years as CotYears;
    const r = await cached(cacheKey("pos:cot-overview", { years }), 6 * 60 * MIN, () =>
      computeCotOverview(years),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  dmx: publicQuery.input(DmxInput).query(async ({ input }) => {
    const r = await cached(cacheKey("pos:dmx", input), 15 * MIN, () => computeDmx(input.pair));
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  direction: publicQuery.query(async () => {
    const r = await cached("pos:direction", 15 * MIN, computeDirection);
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
