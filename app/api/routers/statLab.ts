/**
 * Stat lab — univariate diagnostics plus optional OLS / rolling correlation
 * against a second asset. Histories go through cachedHistories.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cachedHistories } from "../lib/history";
import { coreAssets, assetOptions, isIntraday, rangeToken, WINDOW_DAYS } from "../lib/assets";
import { alignByDate, histogram, kurtosis, mean, simpleReturns, skewness, stdev } from "../lib/stats/basic";
import { adfTest } from "../lib/stats/adf";
import { acf, ljungBox, pacf } from "../lib/stats/autocorr";
import { halfLife } from "../lib/stats/cointegration";
import { hurstRs } from "../lib/stats/hurst";
import { olsSimple } from "../lib/stats/regression";
import { rollingCorr } from "../lib/stats/rolling";
import { regimes } from "../lib/stats/regime";

const RANGES = ["90D", "1Y", "2Y", "5Y"] as const;

const Input = z.object({
  asset: z.string().default("EURUSD"),
  vs: z.string().optional(),
  range: z.enum(RANGES).default("1Y"),
});

export const statLabRouter = createRouter({
  assets: publicQuery.query(() => ({
    assets: assetOptions(),
    stale: false,
    updatedAt: Date.now(),
  })),

  summary: publicQuery.input(Input).query(async ({ input }) => {
    const days = WINDOW_DAYS[input.range] ?? 365;
    const intra = isIntraday(input.range);
    const keys = coreAssets().map((a) => a.key);
    const r = await cachedHistories(keys, rangeToken(days, intra), days, intra);
    const h = r.data[input.asset];
    if (!h) throw new Error(`No history for ${input.asset}`);
    const closes = h.closes;
    const dates = h.dates;
    const rets = simpleReturns(closes);
    const lags = 20;
    const a = acf(rets, lags);
    const p = pacf(rets, lags);
    const adf = adfTest(closes);
    let ols = null;
    let roll: (number | null)[] | null = null;
    let vsDates: string[] | null = null;
    if (input.vs && input.vs !== input.asset && r.data[input.vs]) {
      const aligned = alignByDate([h, r.data[input.vs]!]);
      if (aligned.dates.length > 10) {
        const fit = olsSimple(aligned.closes[0], aligned.closes[1]);
        ols = {
          intercept: fit.coefficients[0],
          beta: fit.coefficients[1],
          se: fit.se,
          t: fit.t,
          p: fit.p,
          r2: fit.r2,
          n: fit.n,
        };
        const ry = simpleReturns(aligned.closes[0]);
        const rx = simpleReturns(aligned.closes[1]);
        roll = rollingCorr(ry, rx, 21);
        vsDates = aligned.dates.slice(1);
      }
    }
    const marks = regimes(rets, 21);
    return {
      asset: input.asset,
      dates,
      closes,
      returns: rets,
      stats: {
        n: closes.length,
        mean: mean(rets),
        vol: stdev(rets),
        skew: skewness(rets),
        kurt: kurtosis(rets),
        hurst: hurstRs(rets),
        halfLife: halfLife(closes),
      },
      adf,
      acf: a.map((value, lag) => ({ lag, value })),
      pacf: p.map((value, lag) => ({ lag, value })),
      ljungBox: ljungBox(rets, 10),
      histogram: histogram(rets, 17),
      regimes: marks.map((m, i) =>
        m == null ? null : { date: dates[i + 1], ...m },
      ),
      ols,
      rollingCorr: roll,
      vsDates,
      stale: r.stale,
      updatedAt: r.updatedAt,
    };
  }),
});
