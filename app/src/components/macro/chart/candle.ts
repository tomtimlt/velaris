/**
 * Band geometry for candle / volume / oscillator panes.
 *
 * `createPlot` spaces points (index 0 and n-1 on the plot edges) and six
 * existing charts depend on that. Candles need a slot per bar instead, so
 * the band is built beside the plot and only `x` / `indexAt` are overridden.
 */
import type { Plot } from './scale'

export type Band = {
  slotW: number
  bodyW: number
  slot: (i: number) => number
  center: (i: number) => number
  indexAt: (px: number) => number
}

/**
 * Equal-width slots across `plotW`. `gapRatio` is the unused fraction of each
 * slot; the body is what remains, floored at 1 px so a single bar still shows.
 */
export function createBand(plotW: number, left: number, count: number, gapRatio = 0.28): Band {
  const n = Math.max(count, 0)
  const slotW = n > 0 ? plotW / n : 0
  const bodyW = Math.max(slotW * (1 - gapRatio), 1)
  return {
    slotW,
    bodyW,
    slot: (i) => left + i * slotW,
    center: (i) => left + i * slotW + slotW / 2,
    indexAt: (px) => {
      if (n <= 0 || slotW <= 0) return 0
      return Math.min(n - 1, Math.max(0, Math.floor(px / slotW)))
    },
  }
}

export type CandleGeom = {
  up: boolean
  x: number
  y: number
  width: number
  bodyH: number
  wick: { x1: number; x2: number; y1: number; y2: number }
}

/**
 * Pixel rect + wick for one OHLC bar. `bodyH` is at least 1 px so a doji
 * (open === close) stays visible as a tick rather than vanishing.
 */
export function candleGeometry(
  o: number,
  h: number,
  l: number,
  c: number,
  i: number,
  band: Band,
  y: (v: number) => number,
): CandleGeom {
  const up = c >= o
  const top = y(Math.max(o, c))
  const bot = y(Math.min(o, c))
  const cx = band.center(i)
  return {
    up,
    x: cx - band.bodyW / 2,
    y: top,
    width: band.bodyW,
    bodyH: Math.max(bot - top, 1),
    wick: { x1: cx, x2: cx, y1: y(h), y2: y(l) },
  }
}

/** Plot whose x-scale is band-centred, keeping ChartFrame / hover working. */
export function plotWithBand(base: Plot, band: Band): Plot {
  return { ...base, x: band.center, indexAt: band.indexAt }
}
