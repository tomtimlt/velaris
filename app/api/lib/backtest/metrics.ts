import type { Metrics, Trade } from "./types"

function mean(xs: number[]): number {
  if (xs.length === 0) return 0
  let s = 0
  for (const x of xs) s += x
  return s / xs.length
}

function stdev(xs: number[]): number {
  if (xs.length < 2) return 0
  const m = mean(xs)
  let a = 0
  for (const x of xs) a += (x - m) * (x - m)
  return Math.sqrt(a / (xs.length - 1))
}

function downsideDev(xs: number[]): number {
  if (xs.length < 2) return 0
  let a = 0
  let n = 0
  for (const x of xs) {
    if (x < 0) {
      a += x * x
      n += 1
    }
  }
  return n === 0 ? 0 : Math.sqrt(a / n)
}

/**
 * Bars per calendar year from the median gap. Daily weekends keep the median
 * at one day; 15-minute bars land near 35_000. Hardcoding 252 would scale
 * intraday Sharpe by an order of magnitude.
 */
export function inferBarsPerYear(dates: string[]): number {
  if (dates.length < 2) return 252
  const gaps: number[] = []
  for (let i = 1; i < dates.length; i++) {
    const a = new Date(dates[i - 1]).getTime()
    const b = new Date(dates[i]).getTime()
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) gaps.push(b - a)
  }
  if (gaps.length === 0) return 252
  gaps.sort((x, y) => x - y)
  const median = gaps[Math.floor(gaps.length / 2)]
  return (365.25 * 86400_000) / median
}

function barReturns(equity: number[]): number[] {
  const out: number[] = []
  for (let i = 1; i < equity.length; i++) {
    const prev = equity[i - 1]
    out.push(prev === 0 ? 0 : equity[i] / prev - 1)
  }
  return out
}

function maxDrawdown(equity: number[]): { dd: number; bars: number } {
  let peak = equity[0] ?? 1
  let dd = 0
  let bars = 0
  let cur = 0
  let peakI = 0
  for (let i = 0; i < equity.length; i++) {
    if (equity[i] >= peak) {
      peak = equity[i]
      peakI = i
      cur = 0
    } else {
      const d = equity[i] / peak - 1
      cur = i - peakI
      if (d < dd) {
        dd = d
        bars = cur
      }
    }
  }
  return { dd, bars }
}

function fin(n: number): number {
  return Number.isFinite(n) ? n : 0
}

export function computeMetrics(
  equity: number[],
  dates: string[],
  trades: Trade[],
  inMarket: number,
): Metrics {
  const empty: Metrics = {
    totalReturn: 0,
    cagr: 0,
    volatility: 0,
    sharpe: 0,
    sortino: 0,
    calmar: 0,
    maxDrawdown: 0,
    maxDrawdownBars: 0,
    winRate: 0,
    profitFactor: 0,
    expectancy: 0,
    payoff: 0,
    exposure: 0,
    trades: 0,
    barsPerYear: inferBarsPerYear(dates),
  }
  if (equity.length < 2) return empty

  const rets = barReturns(equity)
  const bpy = inferBarsPerYear(dates)
  const last = equity[equity.length - 1]
  const totalReturn = last - 1
  const years = equity.length / bpy
  const cagr = years > 0 && last > 0 ? Math.pow(last, 1 / years) - 1 : 0
  const vol = stdev(rets) * Math.sqrt(bpy)
  const mu = mean(rets)
  const sd = stdev(rets)
  const sharpe = sd === 0 ? 0 : (mu / sd) * Math.sqrt(bpy)
  const ddwn = downsideDev(rets)
  const sortino = ddwn === 0 ? 0 : (mu / ddwn) * Math.sqrt(bpy)
  const { dd, bars } = maxDrawdown(equity)
  const calmar = dd === 0 ? 0 : cagr / Math.abs(dd)

  const wins = trades.filter((t) => t.ret > 0)
  const losses = trades.filter((t) => t.ret < 0)
  const gw = wins.reduce((a, t) => a + t.ret, 0)
  const gl = Math.abs(losses.reduce((a, t) => a + t.ret, 0))
  const avgW = wins.length ? gw / wins.length : 0
  const avgL = losses.length ? gl / losses.length : 0

  return {
    totalReturn: fin(totalReturn),
    cagr: fin(cagr),
    volatility: fin(vol),
    sharpe: fin(sharpe),
    sortino: fin(sortino),
    calmar: fin(calmar),
    maxDrawdown: fin(dd),
    maxDrawdownBars: bars,
    winRate: trades.length === 0 ? 0 : (wins.length / trades.length) * 100,
    profitFactor: gl === 0 ? 0 : fin(gw / gl),
    expectancy: trades.length === 0 ? 0 : fin(mean(trades.map((t) => t.ret))),
    payoff: avgL === 0 ? 0 : fin(avgW / avgL),
    exposure: equity.length === 0 ? 0 : fin(inMarket / equity.length),
    trades: trades.length,
    barsPerYear: bpy,
  }
}
