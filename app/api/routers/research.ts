/**
 * Research — the article feed and the session recaps built on it.
 *
 * Both read one merged RSS pull, cached once: the recap is a regrouping of
 * the same headlines rather than a second source, so fetching twice would
 * cost two sets of requests to produce one set of facts.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached } from "../lib/http";
import { fetchFeeds, BANK_FEEDS, SQUAWK_FEEDS, TICKER_FEEDS, type FeedItem } from "../lib/rss";
import { allTags, isMarketRelevant, tagsFor } from "../lib/assetTags";
import { buildRecaps } from "../lib/research";

const MIN = 60_000;

/** Both feed sets merged; fetchFeeds de-duplicates the overlap by title. */
const RESEARCH_FEEDS = [
  ...SQUAWK_FEEDS,
  ...TICKER_FEEDS.filter((t) => !SQUAWK_FEEDS.some((s) => s.url === t.url)),
];

async function pull(): Promise<FeedItem[]> {
  const items = await fetchFeeds(RESEARCH_FEEDS, 60);
  // Several general feeds carry personal-finance columns beside their news.
  return items.filter((i) => isMarketRelevant(i.title));
}

/** 10 min: the feeds publish continuously but several rate-limit on burst. */
const cachedPull = () => cached("research:feed:v1", 10 * MIN, pull);
const cachedBanks = () =>
  cached("research:banks:v1", 20 * MIN, () => fetchFeeds(BANK_FEEDS, 40));

const ArticleInput = z.object({
  /** Tag id from assetTags, or "" for everything. */
  tag: z.string().max(12).default(""),
  search: z.string().max(120).default(""),
  urgentOnly: z.boolean().default(false),
  horizon: z.enum(["all", "daily", "weekly", "banks"]).default("all"),
  limit: z.number().int().min(10).max(200).default(80),
});

export const researchRouter = createRouter({
  articles: publicQuery.input(ArticleInput).query(async ({ input }) => {
    const wire = await cachedPull();
    let pool: FeedItem[] = wire.data;
    let stale = wire.stale;
    let updatedAt = wire.updatedAt;

    if (input.horizon === "banks") {
      const banks = await cachedBanks();
      pool = banks.data;
      stale = banks.stale;
      updatedAt = banks.updatedAt;
    } else if (input.horizon === "daily" || input.horizon === "weekly") {
      const banks = await cachedBanks().catch(() => null);
      if (banks) {
        const seen = new Set(pool.map((i) => i.title.toLowerCase().slice(0, 90)));
        for (const item of banks.data) {
          const key = item.title.toLowerCase().slice(0, 90);
          if (seen.has(key)) continue;
          seen.add(key);
          pool.push(item);
        }
        stale = stale || banks.stale;
        updatedAt = Math.max(updatedAt, banks.updatedAt);
      }
      const maxAge = input.horizon === "daily" ? 36 * 3600_000 : 8 * 86400_000;
      const cutoff = Date.now() - maxAge;
      pool = pool.filter((i) => Date.parse(i.ts) >= cutoff);
    }

    const needle = input.search.trim().toLowerCase();
    const articles = pool
      .map((i) => ({
        id: `${i.source}-${i.ts}-${i.title.slice(0, 40)}`,
        title: i.title,
        url: i.url,
        ts: i.ts,
        source: i.source,
        urgent: i.urgent,
        tags: tagsFor(i.title),
      }))
      .filter((a) => {
        if (input.urgentOnly && !a.urgent) return false;
        if (input.tag && !a.tags.some((t) => t.id === input.tag)) return false;
        if (needle && !a.title.toLowerCase().includes(needle)) return false;
        return true;
      })
      .sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts))
      .slice(0, input.limit);

    return {
      articles,
      tags: allTags(),
      total: pool.length,
      stale,
      updatedAt,
    };
  }),

  dailyRecap: publicQuery.query(async () => {
    const r = await cachedPull();
    return {
      // Three stories is the floor for something to read as a session recap.
      recaps: buildRecaps(r.data, 3),
      stale: r.stale,
      updatedAt: r.updatedAt,
    };
  }),
});
