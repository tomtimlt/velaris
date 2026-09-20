/**
 * Centered moving average. Length is preserved; the window shrinks at the
 * edges so January / December stay anchored instead of going blank.
 */
export function movingAverage(values: number[], window: number): number[] {
  if (values.length === 0 || window <= 1) return values.slice()
  const span = Math.max(1, Math.floor(window))
  const half = Math.floor(span / 2)
  const out = new Array<number>(values.length)
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - half)
    const end = Math.min(values.length, i + half + 1)
    let sum = 0
    for (let j = start; j < end; j++) sum += values[j]
    out[i] = sum / (end - start)
  }
  return out
}
