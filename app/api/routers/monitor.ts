/**
 * Monitor — full-screen world map data.
 *
 * Live layers (SEIS, MIL, NEWS, PM, ZONE, TRADE) plus the country Overview / POP
 * snapshot and the FX tape. Structural layers without a free source (AIS,
 * POWER) are not served here; the client greys those toggles out.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached } from "../lib/http";
import { fetchQuakes } from "../lib/quakes";
import { fetchMilFlights } from "../lib/milflights";
import { fetchGeoNewsItems, projectGeoNews, type Importance } from "../lib/geonews";
import { CONVERGENCE_ZONES, ZONES_UPDATED_AT } from "../lib/zones";
import { fetchPmGeo } from "../lib/pmGeo";
import { computeCountryLayer } from "../lib/countryData";
import { fetchTrade } from "../lib/trade";
import { ASSETS } from "../lib/assets";
import { fetchYahooQuotes } from "../lib/providers";

const MIN = 60_000;

const ALL_IMPORTANCE = ["critical", "high", "medium", "low", "info"] as const;

const NewsInput = z.object({
  windowHours: z.union([z.literal(1), z.literal(6), z.literal(12), z.literal(24)]).default(24),
  importance: z.array(z.enum(ALL_IMPORTANCE)).default([...ALL_IMPORTANCE]),
});

const CountryInput = z.object({
  iso2: z.string().length(2),
});

export const monitorRouter = createRouter({
  quakes: publicQuery.query(async () => {
    const r = await cached("monitor:quakes", 5 * MIN, fetchQuakes);
    return { quakes: r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  milFlights: publicQuery.query(async () => {
    const r = await cached("monitor:mil", 30_000, fetchMilFlights);
    return { flights: r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  news: publicQuery.input(NewsInput).query(async ({ input }) => {
    const keep = input.importance as Importance[];
    const r = await cached("monitor:news:raw:v2", 30_000, fetchGeoNewsItems);
    const data = projectGeoNews(r.data, input.windowHours, keep);
    return { ...data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  zones: publicQuery.query(async () => {
    const r = await cached("monitor:zones", 2 * MIN, async () => ({
      zones: CONVERGENCE_ZONES,
      editorialAt: ZONES_UPDATED_AT,
    }));
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  pm: publicQuery.query(async () => {
    const r = await cached("monitor:pm:v2", 2 * MIN, fetchPmGeo);
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  trade: publicQuery.query(async () => {
    const r = await cached("monitor:trade:v1", 24 * 60 * MIN, fetchTrade);
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  countryLayer: publicQuery.query(async () => {
    const r = await cached("monitor:country-layer", 24 * 60 * MIN, computeCountryLayer);
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  country: publicQuery.input(CountryInput).query(async ({ input }) => {
    const iso2 = input.iso2.toUpperCase();
    const r = await cached("monitor:country-layer", 24 * 60 * MIN, computeCountryLayer);
    const overview = r.data.overviews.find((o) => o.iso2 === iso2) ?? null;
    const population = r.data.population.find((p) => p.iso2 === iso2) ?? null;
    return { overview, population, stale: r.stale, updatedAt: r.updatedAt };
  }),

  tape: publicQuery.query(async () => {
    const r = await cached("monitor:tape", 30_000, async () => {
      const fx = ASSETS.filter((a) => a.klass === "forex");
      const quotes = await fetchYahooQuotes(fx.map((a) => a.symbol));
      return fx.map((a) => {
        const q = quotes[a.symbol];
        return {
          pair: a.key,
          price: q?.price ?? null,
          changePct: q?.changePct ?? null,
        };
      });
    });
    return { quotes: r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
