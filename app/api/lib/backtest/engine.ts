/**
 * Event-driven backtest on OHLCV.
 *
 * 1. A signal at bar `i` fills at the open of `i+1`. No look-ahead: a signal
 *    on the last bar produces no trade. When `candles` is false the fill is
 *    the close of `i+1` and `executedOnClose` is set so the page can legend it.
 * 2. Costs are charged on `|Δposition|` — flat→long is one unit, short→long
 *    is two (close the short and open the long).
 * 3. Stops and targets are tested against the bar's `lows` / `highs`. If both
 *    are touched in the same bar, the stop is assumed to hit first.
 */
import { computeIndicators } from "../indicators"
import { computeMetrics } from "./metrics"
import type { BacktestResult, EngineOpts, OhlcBars, Side, Trade } from "./types"

function atrSeries(bars: OhlcBars, period: number): (number | null)[] {
  const s = computeIndicators(bars, [{ id: "atr", params: { period } }], { candles: true })
  return s[0]?.outputs[0]?.values ?? bars.closes.map(() => null)
}

function fillPrice(bars: OhlcBars, i: number, onClose: boolean): number {
  return onClose ? bars.closes[i] : bars.opens[i]
}

function stopHit(side: 1 | -1, stop: number, high: number, low: number): boolean {
  return side === 1 ? low <= stop : high >= stop
}

function targetHit(side: 1 | -1, target: number, high: number, low: number): boolean {
  return side === 1 ? high >= target : low <= target
}

export function runBacktest(
  bars: OhlcBars,
  signals: Side[],
  opts: EngineOpts = {},
): BacktestResult {
  const n = bars.closes.length
  const onClose = !bars.candles
  const costRate = (opts.costBps ?? 0) / 10_000
  const stopAtr = opts.stopAtr ?? 0
  const targetAtr = opts.targetAtr ?? 0
  const atr = stopAtr > 0 || targetAtr > 0 ? atrSeries(bars, opts.atrPeriod ?? 14) : null

  let pos: Side = 0
  let entry = 0
  let entryBar = -1
  let stop: number | null = null
  let target: number | null = null
  let last = bars.closes[0]
  let running = 1
  let inMarket = 0
  const trades: Trade[] = []
  const equity: number[] = new Array(n)
  equity[0] = 1

  const closeTrade = (exitBar: number, price: number, reason: Trade["reason"]) => {
    if (pos === 0) return
    const ret = pos * ((price - entry) / entry)
    trades.push({
      entryBar,
      exitBar,
      entryDate: bars.dates[entryBar],
      exitDate: bars.dates[exitBar],
      side: pos,
      entry,
      exit: price,
      ret,
      reason,
    })
    pos = 0
    stop = null
    target = null
  }

  const openTrade = (bar: number, side: 1 | -1, price: number) => {
    pos = side
    entry = price
    entryBar = bar
    const a = atr?.[bar]
    if (typeof a === "number" && a > 0) {
      stop = stopAtr > 0 ? price - side * a * stopAtr : null
      target = targetAtr > 0 ? price + side * a * targetAtr : null
    } else {
      stop = null
      target = null
    }
  }

  for (let i = 1; i < n; i++) {
    const desired = (signals[i - 1] ?? 0) as Side

    if (desired !== pos) {
      const fill = fillPrice(bars, i, onClose)
      running *= 1 + pos * ((fill - last) / (last || 1))
      running *= 1 - costRate * Math.abs(desired - pos)
      last = fill
      if (pos !== 0) closeTrade(i, fill, "signal")
      if (desired === 1 || desired === -1) openTrade(i, desired, fill)
    }

    if (pos !== 0) {
      const side = pos
      const hitStop = stop != null && stopHit(side, stop, bars.highs[i], bars.lows[i])
      const hitTarget = target != null && targetHit(side, target, bars.highs[i], bars.lows[i])
      if (hitStop || hitTarget) {
        // Same-bar ambiguity: assume the stop is touched first.
        const px = hitStop && stop != null ? stop : target
        if (px == null) continue
        running *= 1 + pos * ((px - last) / (last || 1))
        last = px
        closeTrade(i, px, hitStop ? "stop" : "target")
        equity[i] = running
        continue
      }
    }

    running *= 1 + pos * ((bars.closes[i] - last) / (last || 1))
    last = bars.closes[i]
    if (pos !== 0) inMarket += 1
    equity[i] = running
  }

  if (pos !== 0) closeTrade(n - 1, bars.closes[n - 1], "signal")

  const buyHold: number[] = new Array(n)
  buyHold[0] = 1
  for (let i = 1; i < n; i++) {
    buyHold[i] = buyHold[i - 1] * (bars.closes[i] / (bars.closes[i - 1] || 1))
  }
  const drawdown: number[] = new Array(n)
  let peak = equity[0]
  for (let i = 0; i < n; i++) {
    if (equity[i] > peak) peak = equity[i]
    drawdown[i] = peak === 0 ? 0 : equity[i] / peak - 1
  }

  return {
    trades,
    equity,
    buyHold,
    drawdown,
    dates: bars.dates,
    executedOnClose: onClose,
    metrics: computeMetrics(equity, bars.dates, trades, inMarket),
  }
}
