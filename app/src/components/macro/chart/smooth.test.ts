import { describe, expect, it } from 'vitest'
import { movingAverage } from './smooth'

describe('movingAverage', () => {
  it('returns a copy when the window is 1 or the series is empty', () => {
    expect(movingAverage([], 7)).toEqual([])
    expect(movingAverage([1, 2, 3], 1)).toEqual([1, 2, 3])
    expect(movingAverage([1, 2, 3], 0)).toEqual([1, 2, 3])
  })

  it('preserves length and flattens a spike', () => {
    const src = [0, 0, 10, 0, 0]
    const out = movingAverage(src, 3)
    expect(out).toHaveLength(src.length)
    expect(out[2]).toBeCloseTo(10 / 3)
    expect(out[2]).toBeLessThan(10)
    expect(out[0]).toBe(0)
  })

  it('is a centered mean in the interior', () => {
    expect(movingAverage([1, 2, 3, 4, 5], 3)[2]).toBe(3)
  })
})
