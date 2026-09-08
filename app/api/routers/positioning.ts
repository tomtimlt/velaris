/**
 * Positioning — COT, DMX and the Direction Overview roll-up.
 *
 * COT is the CFTC report as published.
 *
 * DMX combines that speculative positioning with price momentum: the COT legs
 * give a weekly stance per currency, momentum makes it react daily. It is a
 * derived composite, not broker sentiment — no key-less source publishes
 * retail positioning — and the client labels it as such.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { fetchAssetHistory, fetchHistories } from "../lib/history";
import { assetsOf } from "../lib/assets";
import { COT_CONTRACTS, deriveUsdSeries, fetchCotHistory, type CotSeries } from "../lib/cot";
import { computeCotOverview, type CotYears } from "../lib/cotOverview";

const MIN = 60_000;

const CotInput = z.object({ contract: z.string().default("EUR") });
const CotOverviewInput = z.object({
  years: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(5)]).default(5),
});
const DmxInput = z.object({ pair: z.string().default("AUDCHF") });

/** Currencies with a COT leg, so a pair can be decomposed. */
const CCY_LEGS = ["USD", "EUR", "JPY", "GBP", "CHF", "CAD", "AUD", "NZD"];

/** Pairs both of whose legs have COT coverage. */
const DMX_PAIRS = assetsOf("forex")
  .map((a) => a.key)
  .filter((p) => CCY_LEGS.includes(p.slice(0, 3)) && CCY_LEGS.includes(p.slice(3, 6)));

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

async function computeDmx(pair: string) {
  if (!DMX_PAIRS.includes(pair)) throw new Error(`Unsupported pair ${pair}`);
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

  // Weekly evolution: COT stance per report date, momentum as of that date.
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

  // Current reading uses the full price history for the momentum leg.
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
  };
}

// ---------- Direction Overview ----------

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

  // DMX roll-up: leg bias + momentum for every covered pair, in one batch.
  const histories = await fetchHistories(DMX_PAIRS, "6mo", 190);
  const dmx = DMX_PAIRS.map((pair) => {
    const h = histories[pair];
    const bias =
      50 + (latestLongPct(series, pair.slice(0, 3)) - latestLongPct(series, pair.slice(3, 6))) / 2;
    const mom = h ? momentumScore(h.closes) : 0;
    const long = Math.max(
      1,
      Math.min(99, bias * POSITIONING_WEIGHT + (50 + mom * 50) * MOMENTUM_WEIGHT),
    );
    // Trailing readings drive the row sparkline.
    const history = h
      ? Array.from({ length: 26 }, (_, i) => {
          const cut = h.closes.length - (25 - i) * 5;
          return cut > 21
            ? Math.max(1, Math.min(99, bias * POSITIONING_WEIGHT + (50 + momentumScore(h.closes.slice(0, cut)) * 50) * MOMENTUM_WEIGHT))
            : long;
        })
      : [long]
    return { key: pair, long, short: 100 - long, history }
  }).sort((a, b) => a.long - b.long);

  return { cot, dmx };
}

export const positioningRouter = createRouter({
  contracts: publicQuery.query(() => ({
    cot: ["USD", ...Object.keys(COT_CONTRACTS)],
    dmx: DMX_PAIRS,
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
    const r = await cached(cacheKey("pos:dmx", input), 30 * MIN, () => computeDmx(input.pair));
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt, method: "cot-momentum" as const };
  }),

  direction: publicQuery.query(async () => {
    const r = await cached("pos:direction", 30 * MIN, computeDirection);
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
