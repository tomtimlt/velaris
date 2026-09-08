import { runBacktest } from "./engine"
import { computeMetrics } from "./metrics"
import { mulberry32 } from "./random"
import { signalsFor } from "./strategies"
import type { BacktestResult, EngineOpts, Metrics, OhlcBars, StrategyId, Trade } from "./types"

export type GridSpec = Record<string, number[]>

export type WalkForwardResult = {
  folds: number
  oosMetrics: Metrics
  isSharpe: number
  oosSharpe: number
  /** Sharpe OOS / Sharpe IS. Under ~0.5 the grid was fitted, not found. */
  degradation: number
  equity: number[]
  dates: string[]
}

function cartesian(grid: GridSpec): Record<string, number>[] {
  const keys = Object.keys(grid)
  if (keys.length === 0) return [{}]
  const [head, ...rest] = keys
  const tail = cartesian(Object.fromEntries(rest.map((k) => [k, grid[k]])))
  const out: Record<string, number>[] = []
  for (const v of grid[head]) {
    for (const t of tail) out.push({ [head]: v, ...t })
  }
  return out
}

function sliceBars(bars: OhlcBars, start: number, end: number): OhlcBars {
  return {
    dates: bars.dates.slice(start, end),
    opens: bars.opens.slice(start, end),
    highs: bars.highs.slice(start, end),
    lows: bars.lows.slice(start, end),
    closes: bars.closes.slice(start, end),
    volumes: bars.volumes.slice(start, end),
    candles: bars.candles,
  }
}

function runOne(id: StrategyId, bars: OhlcBars, params: Record<string, number>, opts: EngineOpts): BacktestResult {
  return runBacktest(bars, signalsFor(id, bars, params), opts)
}

/** Sequential-fold walk-forward. The trustworthy number is the stitched OOS equity. */
export function walkForward(
  id: StrategyId,
  bars: OhlcBars,
  grid: GridSpec,
  folds: number,
  opts: EngineOpts = {},
): WalkForwardResult {
  const n = bars.closes.length
  const f = Math.max(2, Math.min(5, Math.floor(folds)))
  const foldLen = Math.floor(n / (f + 1))
  const combos = cartesian(grid)
  const oosEq: number[] = [1]
  const oosDates: string[] = [bars.dates[foldLen] ?? bars.dates[0]]
  let isSharpeAcc = 0
  let isN = 0

  for (let k = 0; k < f; k++) {
    const isEnd = foldLen * (k + 1)
    const oosEnd = Math.min(n, foldLen * (k + 2))
    const isBars = sliceBars(bars, 0, isEnd)
    const oosBars = sliceBars(bars, isEnd, oosEnd)
    if (isBars.closes.length < 20 || oosBars.closes.length < 5) continue

    let best = combos[0] ?? {}
    let bestSharpe = -Infinity
    for (const combo of combos) {
      const r = runOne(id, isBars, combo, opts)
      if (r.metrics.sharpe > bestSharpe) {
        bestSharpe = r.metrics.sharpe
        best = combo
      }
    }
    isSharpeAcc += bestSharpe
    isN += 1
    const oos = runOne(id, oosBars, best, opts)
    const base = oosEq[oosEq.length - 1]
    for (let i = 1; i < oos.equity.length; i++) {
      oosEq.push(base * oos.equity[i])
      oosDates.push(oos.dates[i])
    }
  }

  const isSharpe = isN === 0 ? 0 : isSharpeAcc / isN
  const oosMetrics = computeMetrics(oosEq, oosDates, [], oosEq.length)
  const oosSharpe = oosMetrics.sharpe
  const degradation = isSharpe === 0 ? 0 : oosSharpe / isSharpe
  return { folds: f, oosMetrics, isSharpe, oosSharpe, degradation, equity: oosEq, dates: oosDates }
}

function resample<T>(xs: T[], rng: () => number): T[] {
  const out: T[] = new Array(xs.length)
  for (let i = 0; i < xs.length; i++) out[i] = xs[Math.floor(rng() * xs.length)]
  return out
}

export type BootstrapResult = {
  trials: number
  mean: number
  p5: number
  p50: number
  p95: number
  /** Share of paths whose terminal equity is ≤ 0.5 (halved). */
  pRuin: number
}

/** Trade-sequence bootstrap of terminal return. */
export function bootstrapTrades(trades: Trade[], trials: number, seed: number): BootstrapResult {
  const rng = mulberry32(seed)
  const rets = trades.map((t) => t.ret)
  if (rets.length === 0) return { trials, mean: 0, p5: 0, p50: 0, p95: 0, pRuin: 0 }
  const terminals: number[] = []
  for (let t = 0; t < trials; t++) {
    const seq = resample(rets, rng)
    let eq = 1
    for (const r of seq) eq *= 1 + r
    terminals.push(eq - 1)
  }
  terminals.sort((a, b) => a - b)
  const q = (p: number) => terminals[Math.min(terminals.length - 1, Math.floor(p * terminals.length))]
  const mean = terminals.reduce((a, b) => a + b, 0) / terminals.length
  const pRuin = terminals.filter((x) => 1 + x <= 0.5).length / terminals.length
  return { trials, mean, p5: q(0.05), p50: q(0.5), p95: q(0.95), pRuin }
}

export type PermutationResult = {
  trials: number
  observed: number
  /** Share of sign-flipped Sharpes ≥ observed. High ⇒ luck. */
  pValue: number
}

function sharpeOf(equity: number[], dates: string[]): number {
  return computeMetrics(equity, dates, [], equity.length).sharpe
}

function equityFromReturns(rets: number[]): number[] {
  const eq = [1]
  for (const r of rets) eq.push(eq[eq.length - 1] * (1 + r))
  return eq
}

/** Sign-flip permutation of bar returns: skill vs luck. */
export function permuteReturns(equity: number[], dates: string[], trials: number, seed: number): PermutationResult {
  const rng = mulberry32(seed)
  const rets: number[] = []
  for (let i = 1; i < equity.length; i++) {
    const prev = equity[i - 1]
    rets.push(prev === 0 ? 0 : equity[i] / prev - 1)
  }
  const observed = sharpeOf(equity, dates)
  let beat = 0
  for (let t = 0; t < trials; t++) {
    const flipped = rets.map((r) => (rng() < 0.5 ? -r : r))
    if (sharpeOf(equityFromReturns(flipped), dates) >= observed) beat += 1
  }
  return { trials, observed, pValue: beat / trials }
}
