/**
 * Trend Matrix snapshot. Daily-ish: histories are EOD, cached 6h.
 * `stale` on the payload means the cache served a previous successful run.
 */
import { createRouter, publicQuery } from "../middleware";
import { cached } from "../lib/http";
import { computeTrendMatrix } from "../lib/trend";

const MIN = 60_000;

export const trendRouter = createRouter({
  matrix: publicQuery.query(async () => {
    const r = await cached("trend:matrix:v1", 6 * 60 * MIN, () => computeTrendMatrix());
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
