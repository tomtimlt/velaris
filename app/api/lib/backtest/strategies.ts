import { computeIndicators, type IndicatorRequest } from "../indicators"
import type { OhlcBars, Side, StrategyId, StrategyMeta } from "./types"

export const STRATEGY_CATALOGUE: StrategyMeta[] = [
  {
    id: "smaCross",
    name: "SMA cross",
    params: [
      { key: "fast", label: "Fast", default: 10, min: 2, max: 200 },
      { key: "slow", label: "Slow", default: 30, min: 3, max: 400 },
    ],
  },
  {
    id: "emaCross",
    name: "EMA cross",
    params: [
      { key: "fast", label: "Fast", default: 12, min: 2, max: 200 },
      { key: "slow", label: "Slow", default: 26, min: 3, max: 400 },
    ],
  },
  {
    id: "macdTrend",
    name: "MACD trend",
    params: [
      { key: "fast", label: "Fast", default: 12, min: 2, max: 80 },
      { key: "slow", label: "Slow", default: 26, min: 5, max: 200 },
      { key: "signal", label: "Signal", default: 9, min: 2, max: 50 },
    ],
  },
  {
    id: "donchianBreakout",
    name: "Donchian breakout",
    needsHl: true,
    params: [{ key: "period", label: "Period", default: 20, min: 2, max: 200 }],
  },
  {
    id: "atrChannelBreakout",
    name: "ATR channel",
    needsHl: true,
    params: [
      { key: "period", label: "Period", default: 20, min: 2, max: 200 },
      { key: "mult", label: "Mult", default: 2, min: 0.5, max: 8, step: 0.1 },
    ],
  },
  {
    id: "rsiReversion",
    name: "RSI reversion",
    params: [
      { key: "period", label: "Period", default: 14, min: 2, max: 100 },
      { key: "os", label: "Oversold", default: 30, min: 1, max: 49 },
      { key: "ob", label: "Overbought", default: 70, min: 51, max: 99 },
    ],
  },
  {
    id: "bollingerReversion",
    name: "Bollinger reversion",
    params: [
      { key: "period", label: "Period", default: 20, min: 2, max: 200 },
      { key: "mult", label: "Mult", default: 2, min: 0.5, max: 5, step: 0.1 },
    ],
  },
  { id: "buyHold", name: "Buy & hold", params: [] },
]

function values(bars: OhlcBars, spec: IndicatorRequest, key: string): (number | null)[] {
  const s = computeIndicators(bars, [spec], { candles: bars.candles, volume: bars.volumes.some((v) => v > 0) })
  return s[0]?.outputs.find((o) => o.key === key)?.values ?? bars.closes.map(() => null)
}

function compare(fast: (number | null)[], slow: (number | null)[]): Side[] {
  const n = fast.length
  const out: Side[] = new Array(n)
  for (let i = 0; i < n; i++) {
    const a = fast[i]
    const b = slow[i]
    out[i] = a == null || b == null ? 0 : a > b ? 1 : a < b ? -1 : 0
  }
  return out
}

export function signalsFor(id: StrategyId, bars: OhlcBars, params: Record<string, number>): Side[] {
  const n = bars.closes.length
  const p = (k: string, d: number) => (Number.isFinite(params[k]) ? params[k] : d)

  switch (id) {
    case "smaCross":
      return compare(
        values(bars, { id: "sma", params: { period: p("fast", 10) } }, "sma"),
        values(bars, { id: "sma", params: { period: p("slow", 30) } }, "sma"),
      )
    case "emaCross":
      return compare(
        values(bars, { id: "ema", params: { period: p("fast", 12) } }, "ema"),
        values(bars, { id: "ema", params: { period: p("slow", 26) } }, "ema"),
      )
    case "macdTrend": {
      const macd = computeIndicators(
        bars,
        [{ id: "macd", params: { fast: p("fast", 12), slow: p("slow", 26), signal: p("signal", 9) } }],
        { candles: bars.candles },
      )[0]
      const line = macd?.outputs.find((o) => o.key === "macd")?.values ?? []
      const sig = macd?.outputs.find((o) => o.key === "signal")?.values ?? []
      return compare(line, sig)
    }
    case "donchianBreakout": {
      const period = p("period", 20)
      const s = computeIndicators(bars, [{ id: "donchian", params: { period } }], { candles: true })[0]
      const upper = s?.outputs.find((o) => o.key === "upper")?.values ?? []
      const lower = s?.outputs.find((o) => o.key === "lower")?.values ?? []
      const out: Side[] = new Array(n).fill(0)
      for (let i = 1; i < n; i++) {
        const u = upper[i - 1]
        const l = lower[i - 1]
        if (u == null || l == null) continue
        if (bars.closes[i] > u) out[i] = 1
        else if (bars.closes[i] < l) out[i] = -1
        else out[i] = out[i - 1]
      }
      return out
    }
    case "atrChannelBreakout": {
      const period = p("period", 20)
      const mult = p("mult", 2)
      const mid = values(bars, { id: "ema", params: { period } }, "ema")
      const width = values(bars, { id: "atr", params: { period } }, "atr")
      const out: Side[] = new Array(n).fill(0)
      for (let i = 1; i < n; i++) {
        const m = mid[i]
        const w = width[i]
        if (m == null || w == null) continue
        if (bars.closes[i] > m + mult * w) out[i] = 1
        else if (bars.closes[i] < m - mult * w) out[i] = -1
        else out[i] = out[i - 1]
      }
      return out
    }
    case "rsiReversion": {
      const rsi = values(bars, { id: "rsi", params: { period: p("period", 14) } }, "rsi")
      const os = p("os", 30)
      const ob = p("ob", 70)
      const out: Side[] = new Array(n).fill(0)
      for (let i = 0; i < n; i++) {
        const v = rsi[i]
        if (v == null) continue
        out[i] = v < os ? 1 : v > ob ? -1 : 0
      }
      return out
    }
    case "bollingerReversion": {
      const s = computeIndicators(
        bars,
        [{ id: "bbands", params: { period: p("period", 20), mult: p("mult", 2) } }],
        { candles: bars.candles },
      )[0]
      const upper = s?.outputs.find((o) => o.key === "upper")?.values ?? []
      const lower = s?.outputs.find((o) => o.key === "lower")?.values ?? []
      const out: Side[] = new Array(n).fill(0)
      for (let i = 0; i < n; i++) {
        const u = upper[i]
        const l = lower[i]
        if (u == null || l == null) continue
        out[i] = bars.closes[i] < l ? 1 : bars.closes[i] > u ? -1 : 0
      }
      return out
    }
    case "buyHold":
      return bars.closes.map(() => 1 as Side)
  }
}
