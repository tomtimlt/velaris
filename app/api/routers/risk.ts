/**
 * Portfolio risk: VaR, allocators, historical stress, sizing.
 * Histories via cachedHistories — same catalogue key as /stat-lab and /pair-trading
 * when the range matches.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cachedHistories } from "../lib/history";
import { coreAssets, assetOptions, isIntraday, rangeToken, WINDOW_DAYS } from "../lib/assets";
import { alignByDate, simpleReturns, stdev } from "../lib/stats/basic";
import { sampleCovariance, shrinkTowardConstCorr } from "../lib/risk/covariance";
import { maxSharpe, minVariance, riskParity } from "../lib/risk/optimise";
import { hrpWeights } from "../lib/risk/cluster";
import {
  cornishFisherVar,
  expectedShortfall,
  historicalVar,
  parametricVar,
} from "../lib/risk/var";
import { averageDrawdown, cdar, equityFromReturns, ewmaVol, mad, ulcerIndex } from "../lib/risk/vol";
import { replayStress } from "../lib/risk/stress";
import { atrSize, fixedFraction, kelly, positionSize, quoteToAccountRate } from "../lib/risk/sizing";
import { fetchAssetHistory } from "../lib/history";

const RANGES = ["90D", "1Y", "2Y", "5Y"] as const;
const METHODS = ["minVariance", "maxSharpe", "riskParity", "hrp"] as const;

const BoardInput = z.object({
  range: z.enum(RANGES).default("5Y"),
  keys: z.array(z.string()).optional(),
  method: z.enum(METHODS).default("riskParity"),
});

const SizeInput = z.object({
  winRate: z.number().min(0).max(1).default(0.55),
  payoff: z.number().min(0).default(1.5),
  fraction: z.number().min(0).max(1).default(0.25),
  equity: z.number().min(0).default(100_000),
  riskPct: z.number().min(0).max(1).default(0.01),
  atr: z.number().min(0).default(1),
  atrMult: z.number().min(0).default(2),
  price: z.number().min(0).default(1),
  stopDist: z.number().min(0).default(1),
});

const LotInput = z.object({
  pair: z.string().min(6).max(12).default("EURUSD"),
  account: z.string().min(3).max(3).default("USD"),
  equity: z.number().min(0).default(10_000),
  riskPct: z.number().min(0).max(1).default(0.01),
  stopPips: z.number().min(0).default(50),
  price: z.number().min(0).optional(),
});

export const riskRouter = createRouter({
  assets: publicQuery.query(() => ({
    assets: assetOptions(),
    stale: false,
    updatedAt: Date.now(),
  })),

  board: publicQuery.input(BoardInput).query(async ({ input }) => {
    const days = WINDOW_DAYS[input.range] ?? 365;
    const intra = isIntraday(input.range);
    const universe = coreAssets().map((a) => a.key);
    const r = await cachedHistories(universe, rangeToken(days, intra), days, intra);
    const keys = (input.keys && input.keys.length > 0 ? input.keys : universe).filter(
      (k) => (r.data[k]?.closes.length ?? 0) > 5,
    );
    if (keys.length < 2) throw new Error("Need at least two assets with history");
    const series = keys.map((k) => r.data[k]!);
    const aligned = alignByDate(series);
    const rets = aligned.closes.map(simpleReturns);
    const cov = shrinkTowardConstCorr(sampleCovariance(rets), 0.3);
    const mu = rets.map((row) => row.reduce((s, v) => s + v, 0) / (row.length || 1));
    const weights = {
      minVariance: minVariance(cov),
      maxSharpe: maxSharpe(cov, mu),
      riskParity: riskParity(cov),
      hrp: hrpWeights(cov),
    };
    const w = weights[input.method];
    const port: number[] = [];
    const t = rets[0]?.length ?? 0;
    for (let i = 0; i < t; i++) {
      let s = 0;
      for (let j = 0; j < keys.length; j++) s += w[j] * rets[j][i];
      port.push(s);
    }
    const eq = equityFromReturns(port);
    const wMap: Record<string, number> = {};
    keys.forEach((k, i) => {
      wMap[k] = w[i];
    });
    const hist: Record<string, { dates: string[]; closes: number[] } | null> = {};
    for (const k of keys) hist[k] = r.data[k];
    return {
      keys,
      dates: aligned.dates.slice(1),
      weights,
      method: input.method,
      var: {
        historical: historicalVar(port),
        parametric: parametricVar(port),
        cornish: cornishFisherVar(port),
        es: expectedShortfall(port),
        ewma: ewmaVol(port),
        mad: mad(port),
        avgDd: averageDrawdown(eq),
        ulcer: ulcerIndex(eq),
        cdar: cdar(eq),
        vol: stdev(port),
      },
      assetVol: keys.map((k, i) => ({ key: k, vol: stdev(rets[i]) })),
      stress: replayStress(hist, wMap),
      stale: r.stale,
      updatedAt: r.updatedAt,
    };
  }),

  sizing: publicQuery.input(SizeInput).query(({ input }) => ({
    kelly: kelly(input.winRate, input.payoff, input.fraction),
    fullKelly: kelly(input.winRate, input.payoff, 1),
    fixed: fixedFraction(input.equity, input.riskPct, input.stopDist),
    atrUnits: atrSize(input.equity, input.riskPct, input.atr, input.atrMult, input.price),
    stale: false,
    updatedAt: Date.now(),
  })),

  lots: publicQuery.input(LotInput).query(async ({ input }) => {
    const pair = input.pair.replace("/", "").toUpperCase();
    const account = input.account.toUpperCase();
    const hist = await fetchAssetHistory(pair, "5d", 5).catch(() => null);
    const price =
      input.price && input.price > 0
        ? input.price
        : (hist?.closes[hist.closes.length - 1] ?? 0);
    const quote = pair.slice(3, 6);
    const base = pair.slice(0, 3);
    const crosses: Record<string, number> = {};
    if (quote && quote !== account && base !== account) {
      const direct = `${quote}${account}`;
      const inv = `${account}${quote}`;
      const fwd = await fetchAssetHistory(direct, "5d", 5).catch(() => null);
      if (fwd?.closes.length) {
        crosses[direct] = fwd.closes[fwd.closes.length - 1];
      } else {
        const back = await fetchAssetHistory(inv, "5d", 5).catch(() => null);
        if (back?.closes.length) crosses[inv] = back.closes[back.closes.length - 1];
      }
    }
    const quoteToAccount = quoteToAccountRate(pair, account, price, crosses);
    const sized = positionSize({
      equity: input.equity,
      riskPct: input.riskPct,
      stopPips: input.stopPips,
      price,
      pair,
      quoteToAccount,
    });
    return {
      pair,
      account,
      price,
      ...sized,
      stale: false,
      updatedAt: Date.now(),
    };
  }),
});
