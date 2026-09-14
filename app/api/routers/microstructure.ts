/**
 * Microstructure — vol regime heatmap + cross-asset network.
 *
 * The heatmap is a daily snapshot (realized vol percentiles over 5y of daily
 * closes, cached 6h). The network is computed live from intraday bars
 * (partial correlation + lead-lag, cached 15 min per bars/window combo).
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { coreAssets } from "../lib/assets";
import { computeNetwork, computeVolRegime } from "../lib/microstructure";

const MIN = 60_000;

const NetworkInput = z.object({
  bars: z.enum(["1m", "5m", "15m"]).default("1m"),
  windowDays: z.union([z.literal(7), z.literal(10), z.literal(14), z.literal(20)]).default(10),
});

export const microstructureRouter = createRouter({
  assets: publicQuery.query(() => ({
    assets: coreAssets().map((a) => ({ key: a.key, label: a.label, klass: a.klass })),
  })),

  volRegime: publicQuery.query(async () => {
    const r = await cached("microstructure:vol-regime", 6 * 60 * MIN, () => computeVolRegime());
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  network: publicQuery.input(NetworkInput).query(async ({ input }) => {
    const r = await cached(cacheKey("microstructure:network", input), 15 * MIN, () =>
      computeNetwork(input.bars, input.windowDays),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
