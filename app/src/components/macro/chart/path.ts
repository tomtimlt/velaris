/** SVG path builders. Pure — take already-projected coordinate functions. */

type XFn = (i: number) => number
type YFn = (v: number) => number

/** Straight polyline through every point. */
export function linePath(values: number[], x: XFn, y: YFn): string {
  if (values.length === 0) return ''
  return values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(2)},${y(v).toFixed(2)}`)
    .join(' ')
}

/**
 * Polyline that breaks on `null`. Each run of finite values starts a new `M`
 * so indicator warm-up is a gap, not a dive to zero.
 */
export function linePathGapped(values: (number | null)[], x: XFn, y: YFn): string {
  const parts: string[] = []
  let drawing = false
  for (let i = 0; i < values.length; i++) {
    const v = values[i]
    if (v == null) {
      drawing = false
      continue
    }
    parts.push(`${drawing ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`)
    drawing = true
  }
  return parts.join(' ')
}

/** Closed fill between two (possibly gapped) bands — Bollinger, Keltner, Ichimoku. */
export function bandArea(
  upper: (number | null)[],
  lower: (number | null)[],
  x: XFn,
  y: YFn,
): string {
  const parts: string[] = []
  let run: number[] = []
  const flush = () => {
    if (run.length >= 2) {
      const top = run.map((i) => `${x(i).toFixed(2)},${y(upper[i] as number).toFixed(2)}`)
      const bot = [...run]
        .reverse()
        .map((i) => `${x(i).toFixed(2)},${y(lower[i] as number).toFixed(2)}`)
      parts.push(`M${top.join(' L')} L${bot.join(' L')} Z`)
    }
    run = []
  }
  const n = Math.min(upper.length, lower.length)
  for (let i = 0; i < n; i++) {
    if (upper[i] == null || lower[i] == null) flush()
    else run.push(i)
  }
  flush()
  return parts.join(' ')
}

/** Step-after polyline — for discrete series such as prediction-market odds. */
export function stepPath(values: number[], x: XFn, y: YFn): string {
  if (values.length === 0) return ''
  let d = `M${x(0).toFixed(2)},${y(values[0]).toFixed(2)}`
  for (let i = 1; i < values.length; i++) {
    d += ` L${x(i).toFixed(2)},${y(values[i - 1]).toFixed(2)}`
    d += ` L${x(i).toFixed(2)},${y(values[i]).toFixed(2)}`
  }
  return d
}

/**
 * Closes a line down to `baselineY` so it can be filled.
 * Pass the same builder used for the line so area and stroke stay aligned.
 */
export function areaPath(
  values: number[],
  x: XFn,
  y: YFn,
  baselineY: number,
  build: (v: number[], x: XFn, y: YFn) => string = linePath,
): string {
  if (values.length === 0) return ''
  const line = build(values, x, y)
  const lastX = x(values.length - 1).toFixed(2)
  const firstX = x(0).toFixed(2)
  return `${line} L${lastX},${baselineY.toFixed(2)} L${firstX},${baselineY.toFixed(2)} Z`
}

/** Square marker rect props, centred on a point. Squares only — never circles. */
export function squareMarker(cx: number, cy: number, size = 6) {
  const half = size / 2
  return { x: cx - half, y: cy - half, width: size, height: size }
}
