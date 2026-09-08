/**
 * Market Live — the real-time squawk feed.
 * Source: merged financial newswire RSS, newest first.
 */
import { createRouter, publicQuery } from "../middleware";
import { cached } from "../lib/http";
import { fetchFeeds, SQUAWK_FEEDS } from "../lib/rss";

const MIN = 60_000;

export const liveRouter = createRouter({
  /**
   * Merged squawk headlines. Cached for 60s — the feeds themselves update at
   * most once a minute, and the client polls on the same cadence.
   */
  squawk: publicQuery.query(async () => {
    const r = await cached("live:squawk", MIN, () => fetchFeeds(SQUAWK_FEEDS, 40));
    return { items: r.data.slice(0, 120), stale: r.stale, updatedAt: r.updatedAt };
  }),
});
