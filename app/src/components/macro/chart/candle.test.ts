import { describe, expect, it } from 'vitest'
import { candleGeometry, createBand } from './candle'

describe('createBand', () => {
  it('places first and last centres inside the plot', () => {
    const left = 8
    const plotW = 400
    const band = createBand(plotW, left, 10)
    expect(band.center(0)).toBeGreaterThan(left)
    expect(band.center(0)).toBeLessThan(left + plotW)
    expect(band.center(9)).toBeGreaterThan(left)
    expect(band.center(9)).toBeLessThan(left + plotW)
    expect(band.center(0)).toBeLessThan(band.center(9))
  })

  it('clamps indexAt to the first and last slot', () => {
    const band = createBand(400, 8, 10)
    expect(band.indexAt(-40)).toBe(0)
    expect(band.indexAt(0)).toBe(0)
    expect(band.indexAt(399)).toBe(9)
    expect(band.indexAt(800)).toBe(9)
  })
})

describe('candleGeometry', () => {
  const y = (v: number) => 100 - v
  const band = createBand(200, 0, 4)

  it('classifies up when close is at or above open', () => {
    expect(candleGeometry(10, 12, 8, 11, 0, band, y).up).toBe(true)
    expect(candleGeometry(10, 12, 8, 10, 0, band, y).up).toBe(true)
    expect(candleGeometry(10, 12, 8, 9, 0, band, y).up).toBe(false)
  })

  it('keeps a 1 px body on a doji', () => {
    const g = candleGeometry(10, 14, 6, 10, 1, band, y)
    expect(g.bodyH).toBeGreaterThanOrEqual(1)
  })

  it('draws the wick from high to low', () => {
    const g = candleGeometry(10, 20, 4, 12, 2, band, y)
    expect(g.wick.y1).toBe(y(20))
    expect(g.wick.y2).toBe(y(4))
    expect(g.wick.y1).toBeLessThan(g.wick.y2)
    expect(g.wick.x1).toBe(g.wick.x2)
  })
})
