/**
 * AI Bias — deterministic scorecard plus optional local-LLM narration.
 *
 * Board inputs are the same cached procedures other pages already hit, so this
 * router adds no Yahoo/COT/calendar traffic of its own. Narration never
 * throws when no local model is running: the page shows EmptyState, not Retry.
 */
import { z } from "zod";
import { createRouter, publicMutation, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { computeTrendMatrix } from "../lib/trend";
import { computeCotOverview } from "../lib/cotOverview";
import { fetchCalendar } from "../lib/calendar";
import { riskFromFx, riskFromYahoo } from "../lib/risk-sentiment";
import { biasPrompt, buildBias } from "../lib/bias";
import { completeLocalLlm, probeLocalLlm } from "../lib/llm";
import { completeClaude } from "../lib/claude";

const MIN = 60_000;

async function loadBoard(now: Date) {
  const [trend, cot, calendar] = await Promise.all([
    cached("trend:matrix:v1", 6 * 60 * MIN, () => computeTrendMatrix()),
    cached(cacheKey("pos:cot-overview", { years: 5 }), 6 * 60 * MIN, () => computeCotOverview(5)),
    cached(cacheKey("calendar:v2", { week: "thisweek" }), 15 * MIN, () => fetchCalendar("thisweek")),
  ]);

  let risk = null;
  let riskStale = false;
  let riskAt = 0;
  try {
    const r = await cached("riskYahoo", MIN, riskFromYahoo);
    risk = { score: r.data.score, method: "composite", components: r.data.components };
    riskStale = r.stale;
    riskAt = r.updatedAt;
  } catch {
    try {
      const fx = await cached("riskFx", 5 * MIN, riskFromFx);
      risk = { score: fx.data.score, method: "fx-basket", components: fx.data.components };
      riskStale = fx.stale;
      riskAt = fx.updatedAt;
    } catch {
      risk = null;
    }
  }

  const board = buildBias(
    { trend: trend.data, cot: cot.data, risk, calendar: calendar.data.events },
    now,
  );
  return {
    ...board,
    stale: trend.stale || cot.stale || calendar.stale || riskStale,
    updatedAt: Math.max(trend.updatedAt, cot.updatedAt, calendar.updatedAt, riskAt),
  };
}

export const biasRouter = createRouter({
  board: publicQuery.query(async () => loadBoard(new Date())),

  narrative: publicQuery.input(z.object({ asset: z.string().default("EURUSD") })).query(async ({ input }) => {
    const board = await loadBoard(new Date());
    const row = board.rows.find((r) => r.key === input.asset);
    const llm = await probeLocalLlm();
    if (!llm.available || !row) {
      return {
        available: false as const,
        text: null,
        model: null,
        stale: board.stale,
        updatedAt: board.updatedAt,
      };
    }

    const bucket = Math.round(row.score / 5);
    const r = await cached(cacheKey("bias:narrative:v1", { asset: input.asset, scoreBucket: bucket }), 30 * MIN, async () => {
      const text = await completeLocalLlm(biasPrompt(row, board.asOf), llm);
      return { text, model: llm.model };
    });

    if (!r.data.text) {
      return {
        available: false as const,
        text: null,
        model: null,
        stale: board.stale,
        updatedAt: board.updatedAt,
      };
    }
    return {
      available: true as const,
      text: r.data.text,
      model: r.data.model,
      stale: r.stale || board.stale,
      updatedAt: r.updatedAt,
    };
  }),

  claudeNarrative: publicMutation.input(z.object({ asset: z.string().default("EURUSD") })).mutation(async ({ input }) => {
    const board = await loadBoard(new Date());
    const row = board.rows.find((r) => r.key === input.asset);
    if (!row) throw new Error(`Unknown asset: ${input.asset}`);

    const bucket = Math.round(row.score / 5);
    const r = await cached(cacheKey("bias:claude:v1", { asset: input.asset, scoreBucket: bucket }), 30 * MIN, () =>
      completeClaude(biasPrompt(row, board.asOf)),
    );
    return {
      asset: input.asset,
      text: r.data.text,
      model: r.data.model,
      stale: r.stale || board.stale,
      updatedAt: r.updatedAt,
    };
  }),
});
