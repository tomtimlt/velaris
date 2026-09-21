/**
 * Macro Data — the economic indicator library.
 * Source: FRED locally; DBnomics/BLS, Eurostat, ONS, ECB, Yahoo, Treasury,
 * NY Fed and World Bank on Vercel (St. Louis blocks most hosted egress).
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey, mapLimit } from "../lib/http";
import {
  COUNTRIES,
  INDICATORS,
  displayUnit,
  fetchFredSeries,
  fredSource,
  transformSeries,
  type IndicatorMeta,
} from "../lib/fred";

const MIN = 60_000;

const CountryInput = z.object({ country: z.string().default("US") });
const SeriesInput = z.object({
  id: z.string(),
  /** Years of history to return; 0 means everything. */
  years: z.number().int().min(0).max(100).default(5),
});

/** Headline indicators shown as KPI cards, in display order. */
const OVERVIEW: Record<string, string[]> = {
  US: ["us-nfp", "us-cpi", "us-corepce", "us-unrate", "us-retail", "us-dgs10"],
  EA: ["ea-cpi", "ea-unrate", "ea-gdp", "ea-rate"],
  UK: ["uk-cpi", "uk-unrate", "uk-gdp"],
  JP: ["jp-cpi", "jp-unrate"],
};

async function latestFor(meta: IndicatorMeta) {
  const raw = await fetchFredSeries(meta.series);
  const series = transformSeries(raw, meta.transform);
  const last = series[series.length - 1];
  const prev = series[series.length - 2];
  return {
    id: meta.id,
    label: meta.label,
    unit: displayUnit(meta),
    digits: meta.digits ?? 1,
    value: last?.value ?? 0,
    date: last?.date ?? "",
    change: last && prev ? last.value - prev.value : 0,
  };
}

async function computeOverview(country: string) {
  const ids = OVERVIEW[country] ?? OVERVIEW.US;
  const metas = ids
    .map((id) => INDICATORS.find((i) => i.id === id))
    .filter((m): m is IndicatorMeta => m != null);

  const cards = await mapLimit(metas, 4, async (m) => {
    try {
      return await latestFor(m);
    } catch {
      return null;
    }
  });
  const ok = cards.filter((c): c is NonNullable<typeof c> => c != null);
  if (ok.length === 0) {
    throw new Error(`No indicators available for ${country} (FRED blocked and stand-ins failed)`);
  }
  return { cards: ok };
}

async function computeSeries(id: string, years: number) {
  const meta = INDICATORS.find((i) => i.id === id);
  if (!meta) throw new Error(`Unknown indicator ${id}`);

  const raw = await fetchFredSeries(meta.series);
  // Captured right after the fetch so the label rides along in the cache with
  // the data it describes, rather than reading a Map that may have since moved.
  const source = fredSource(meta.series);
  const series = transformSeries(raw, meta.transform);
  const cutoff =
    years > 0 ? new Date(Date.now() - years * 365.25 * 86400_000).toISOString().slice(0, 10) : "";
  const points = cutoff ? series.filter((p) => p.date >= cutoff) : series;

  return {
    id: meta.id,
    label: meta.label,
    unit: displayUnit(meta),
    digits: meta.digits ?? 1,
    category: meta.category,
    fredSeries: meta.series,
    source,
    points: points.length > 1 ? points : series.slice(-2),
  };
}

export const macroDataRouter = createRouter({
  /** Library catalogue + category counts for the sidebar. */
  catalogue: publicQuery.input(CountryInput).query(({ input }) => {
    const items = INDICATORS.filter((i) => i.country === input.country);
    const counts = new Map<string, number>();
    for (const i of items) counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
    return {
      countries: COUNTRIES,
      categories: [...counts.entries()].map(([name, count]) => ({ name, count })),
      indicators: items.map((i) => ({
        id: i.id,
        label: i.label,
        category: i.category,
        unit: displayUnit(i),
      })),
      overview: OVERVIEW[input.country] ?? OVERVIEW.US,
    };
  }),

  overview: publicQuery.input(CountryInput).query(async ({ input }) => {
    const r = await cached(cacheKey("macro:v6:overview", input), 60 * MIN, () =>
      computeOverview(input.country),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  series: publicQuery.input(SeriesInput).query(async ({ input }) => {
    const r = await cached(cacheKey("macro:v6:series", input), 60 * MIN, () =>
      computeSeries(input.id, input.years),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
