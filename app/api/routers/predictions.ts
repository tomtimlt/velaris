/**
 * Prediction market radar.
 * Polymarket when reachable, Kalshi otherwise — see api/lib/predictions.ts.
 */
import { createRouter, publicQuery } from "../middleware";
import { cached } from "../lib/http";
import { fetchPredictions } from "../lib/predictions";

const MIN = 60_000;

export const predictionsRouter = createRouter({
  radar: publicQuery.query(async () => {
    const r = await cached("predictions:radar:v2", 10 * MIN, () => fetchPredictions(12));
    return {
      markets: r.data.markets,
      source: r.data.source,
      stale: r.stale,
      updatedAt: r.updatedAt,
    };
  }),
});
