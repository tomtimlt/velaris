/**
 * Backtest — strategy run, robustness, saved snapshots.
 *
 * Bars are the same `chart:bars:v1` payload as /chart, so a run after a
 * chart view costs zero Yahoo. Indicator params and grid seeds never enter
 * the cache key.
 */
import { z } from "zod";
import { createRouter, publicMutation, publicQuery } from "../middleware";
import { loadBars } from "../lib/bars";
import { assetOptions, WINDOW_DAYS } from "../lib/assets";
import { CHART_RANGES } from "./chart";
import { STRATEGY_CATALOGUE, signalsFor } from "../lib/backtest/strategies";
import { runBacktest } from "../lib/backtest/engine";
import {
  bootstrapTrades,
  permuteReturns,
  walkForward,
} from "../lib/backtest/robustness";
import {
  STRATEGY_IDS,
  type OhlcBars,
  type StrategyId,
} from "../lib/backtest/types";
import { addRun, listRuns, removeRun } from "../lib/backtestStore";
import {
  addUserBacktestRun,
  listUserBacktestRuns,
  removeUserBacktestRun,
} from "../lib/accountStore";
import { scoped } from "../lib/scope";
import { trimOhlc } from "../lib/history";

const RunInput = z.object({
  asset: z.string().default("EURUSD"),
  range: z.enum(CHART_RANGES).default("1Y"),
  strategy: z.enum(STRATEGY_IDS).default("smaCross"),
  params: z.record(z.string(), z.number()).default({}),
  costBps: z.number().min(0).max(100).default(1),
  stopAtr: z.number().min(0).max(20).default(0),
  targetAtr: z.number().min(0).max(20).default(0),
});

const RobustInput = RunInput.extend({
  grid: z.record(z.string(), z.array(z.number()).max(8)).default({}),
  folds: z.number().int().min(2).max(5).default(3),
  trials: z.number().int().min(20).max(400).default(100),
  seed: z.number().int().default(1),
}).refine(v => Object.keys(v.grid).length <= 2, {
  message: "Walk-forward grid is capped at 2 swept params",
});

async function loadBacktestBars(
  asset: string,
  range: (typeof CHART_RANGES)[number]
): Promise<OhlcBars> {
  const days = WINDOW_DAYS[range] ?? 365;
  const r = await loadBars(asset, "1D");
  const trimmed = trimOhlc(r.data, days);
  return { ...trimmed, candles: r.data.candles };
}

function envelope<T>(data: T, stale: boolean, updatedAt: number) {
  return { ...data, stale, updatedAt };
}

export const backtestRouter = createRouter({
  assets: publicQuery.query(() => ({
    assets: assetOptions(),
    stale: false,
    updatedAt: Date.now(),
  })),

  templates: publicQuery.query(() => ({
    templates: STRATEGY_CATALOGUE,
    stale: false,
    updatedAt: Date.now(),
  })),

  run: publicQuery.input(RunInput).query(async ({ input }) => {
    const r = await loadBacktestBars(input.asset, input.range);
    const result = runBacktest(
      r,
      signalsFor(input.strategy as StrategyId, r, input.params),
      {
        costBps: input.costBps,
        stopAtr: input.stopAtr,
        targetAtr: input.targetAtr,
      }
    );
    return envelope(result, false, Date.now());
  }),

  robustness: publicQuery.input(RobustInput).query(async ({ input }) => {
    const bars = await loadBacktestBars(input.asset, input.range);
    const opts = {
      costBps: input.costBps,
      stopAtr: input.stopAtr,
      targetAtr: input.targetAtr,
    };
    const wf = walkForward(
      input.strategy as StrategyId,
      bars,
      input.grid,
      input.folds,
      opts
    );
    const base = runBacktest(
      bars,
      signalsFor(input.strategy as StrategyId, bars, input.params),
      opts
    );
    return envelope(
      {
        walkForward: wf,
        bootstrap: bootstrapTrades(base.trades, input.trials, input.seed),
        permutation: permuteReturns(
          base.equity,
          base.dates,
          input.trials,
          input.seed
        ),
      },
      false,
      Date.now()
    );
  }),

  list: publicQuery.query(async ({ ctx }) => {
    const userId = scoped(ctx);
    return {
      runs: userId ? await listUserBacktestRuns(userId) : await listRuns(),
      stale: false,
      updatedAt: Date.now(),
    };
  }),

  save: publicMutation.input(RunInput).mutation(async ({ ctx, input }) => {
    const userId = scoped(ctx);
    const bars = await loadBacktestBars(input.asset, input.range);
    const result = runBacktest(
      bars,
      signalsFor(input.strategy as StrategyId, bars, input.params),
      {
        costBps: input.costBps,
        stopAtr: input.stopAtr,
        targetAtr: input.targetAtr,
      }
    );
    const run = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      savedAt: Date.now(),
      asset: input.asset,
      range: input.range,
      strategy: input.strategy as StrategyId,
      params: input.params,
      costBps: input.costBps,
      stopAtr: input.stopAtr,
      targetAtr: input.targetAtr,
      metrics: result.metrics,
    };
    const saved = userId
      ? await addUserBacktestRun(userId, run)
      : await addRun(run);
    return { run: saved, stale: false, updatedAt: Date.now() };
  }),

  remove: publicMutation
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = scoped(ctx);
      const ok = userId
        ? await removeUserBacktestRun(userId, input.id)
        : await removeRun(input.id);
      return { ok, stale: false, updatedAt: Date.now() };
    }),
});
