import { describe, expect, it } from 'vitest'
import { columnFillPct, SPLIT_MARKER_PCT } from './Bars.scale'

describe('SplitColumns scale', () => {
  it('maps a 51/49 split to 51% and 49% of the plot', () => {
    expect(columnFillPct(51)).toBe(51)
    expect(columnFillPct(49)).toBe(49)
  })

  it('keeps the 50% marker at mid-height when both sides are 0', () => {
    expect(columnFillPct(0)).toBe(0)
    expect(SPLIT_MARKER_PCT).toBe(50)
  })

  it('clamps out-of-range fills onto 0–100', () => {
    expect(columnFillPct(-4)).toBe(0)
    expect(columnFillPct(140)).toBe(100)
  })
})
