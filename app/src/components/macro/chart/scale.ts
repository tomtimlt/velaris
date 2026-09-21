/** Scale + axis math for the hand-rolled SVG charts. Pure, unit-testable. */

/** Rounds a raw step up to the nearest 1/2/5/10 x 10^n. */
export function niceStep(raw: number): number {
  if (raw <= 0 || !Number.isFinite(raw)) return 1
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const n = raw / mag
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag
}

export interface Domain {
  min: number
  max: number
  ticks: number[]
}

/**
 * Y domain from raw values, padded by `pad` (fraction of range) and split into
 * roughly `tickCount` nice ticks.
 *
 * `anchorZero` keeps 0 inside the domain — the behaviour percentage-change
 * charts rely on so the dashed zero line is always visible.
 */
export function linearDomain(
  values: number[],
  opts: { pad?: number; tickCount?: number; anchorZero?: boolean } = {},
): Domain {
  const { pad = 0.1, tickCount = 4, anchorZero = false } = opts
  let lo = anchorZero ? 0 : Number.POSITIVE_INFINITY
  let hi = anchorZero ? 0 : Number.NEGATIVE_INFINITY
  for (const v of values) {
    if (!Number.isFinite(v)) continue
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    lo = 0
    hi = 1
  }
  const range = hi - lo || 1
  lo -= range * pad
  hi += range * pad
  const step = niceStep((hi - lo) / tickCount)
  const ticks: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    ticks.push(Number(v.toFixed(6)))
  }
  return { min: lo, max: hi, ticks }
}

export interface Padding {
  left: number
  right: number
  top: number
  bottom: number
}

/** Default padding: room on the right for y labels, below for x labels. */
export const DEFAULT_PADDING: Padding = { left: 8, right: 48, top: 8, bottom: 22 }

/** No-axis spark / dual-spark frames sit flush in their box. */
export const ZERO_PADDING: Padding = { left: 0, right: 0, top: 0, bottom: 0 }

export interface Plot {
  padding: Padding
  width: number
  height: number
  plotW: number
  plotH: number
  ready: boolean
  /** index -> px, across `count` evenly spaced points */
  x: (i: number) => number
  /** value -> px */
  y: (v: number) => number
  /** px -> nearest point index, clamped */
  indexAt: (px: number) => number
}

/** Builds the coordinate helpers for one chart render. */
export function createPlot(
  width: number,
  height: number,
  count: number,
  domain: Pick<Domain, 'min' | 'max'>,
  padding: Padding = DEFAULT_PADDING,
): Plot {
  const plotW = Math.max(width - padding.left - padding.right, 0)
  const plotH = Math.max(height - padding.top - padding.bottom, 0)
  const span = domain.max - domain.min || 1
  const divisor = count > 1 ? count - 1 : 1
  return {
    padding,
    width,
    height,
    plotW,
    plotH,
    ready: plotW > 0 && plotH > 0 && count > 1,
    x: (i) => padding.left + (i / divisor) * plotW,
    y: (v) => padding.top + (1 - (v - domain.min) / span) * plotH,
    indexAt: (px) => Math.min(count - 1, Math.max(0, Math.round((px / plotW) * divisor))),
  }
}

/**
 * Pixel → bar slot (floor, not nearest-point). Line charts use `Plot.indexAt`
 * (round); histograms and monthly bars occupy a full slot each.
 */
export function barIndexAt(px: number, plotW: number, count: number): number {
  if (count <= 0 || plotW <= 0) return 0
  return Math.min(count - 1, Math.max(0, Math.floor((px / plotW) * count)))
}

/** Builds the coordinate helpers for a vertical-bar plot (slot-centred x). */
export function createBarPlot(
  width: number,
  height: number,
  count: number,
  domain: Pick<Domain, 'min' | 'max'>,
  padding: Padding = { left: 0, right: 0, top: 4, bottom: 18 },
): Plot {
  const plotW = Math.max(width - padding.left - padding.right, 0)
  const plotH = Math.max(height - padding.top - padding.bottom, 0)
  const span = domain.max - domain.min || 1
  const slot = count > 0 ? plotW / count : plotW
  return {
    padding,
    width,
    height,
    plotW,
    plotH,
    ready: plotW > 0 && plotH > 0 && count > 0,
    x: (i) => padding.left + (i + 0.5) * slot,
    y: (v) => padding.top + (1 - (v - domain.min) / span) * plotH,
    indexAt: (px) => barIndexAt(px, plotW, count),
  }
}

/** Pearson correlation, returned in [-1, 1]. NaN-safe, returns 0 if degenerate. */
export function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length)
  if (n < 2) return 0
  let sa = 0
  let sb = 0
  for (let i = 0; i < n; i++) {
    sa += a[i]
    sb += b[i]
  }
  const ma = sa / n
  const mb = sb / n
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma
    const xb = b[i] - mb
    num += xa * xb
    da += xa * xa
    db += xb * xb
  }
  const den = Math.sqrt(da * db)
  return den === 0 ? 0 : num / den
}

/** Percentage change of each value relative to the first finite value. */
export function toPercentChange(values: number[]): number[] {
  const base = values.find((v) => Number.isFinite(v) && v !== 0)
  if (base == null) return values.map(() => 0)
  return values.map((v) => (Number.isFinite(v) ? ((v - base) / base) * 100 : 0))
}

/** Linear sample of a series at a fractional index. */
export function lerpAt(values: number[], t: number): number {
  if (values.length === 0) return 0
  if (values.length === 1 || !Number.isFinite(t)) return values[0]
  const max = values.length - 1
  const x = Math.min(max, Math.max(0, t))
  const i = Math.floor(x)
  if (i >= max) return values[max]
  const f = x - i
  return values[i] * (1 - f) + values[i + 1] * f
}

/** Fractional index from a plot-relative x in px. */
export function floatIndexAt(px: number, plotW: number, count: number): number {
  if (count <= 1 || plotW <= 0) return 0
  return Math.min(count - 1, Math.max(0, (px / plotW) * (count - 1)))
}
