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
import { fetchFeeds, SQUAWK_FEEDS, TICKER_FEEDS, type FeedItem } from "../lib/rss";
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

const ArticleInput = z.object({
  /** Tag id from assetTags, or "" for everything. */
  tag: z.string().max(12).default(""),
  search: z.string().max(120).default(""),
  urgentOnly: z.boolean().default(false),
  limit: z.number().int().min(10).max(200).default(80),
});

export const researchRouter = createRouter({
  articles: publicQuery.input(ArticleInput).query(async ({ input }) => {
    const r = await cachedPull();

    const needle = input.search.trim().toLowerCase();
    const articles = r.data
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
      .slice(0, input.limit);

    return {
      articles,
      tags: allTags(),
      total: r.data.length,
      stale: r.stale,
      updatedAt: r.updatedAt,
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
