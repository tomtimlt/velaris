import { describe, expect, it } from 'vitest'
import { greatCircle, slicePath, splitAntimeridian, tradeOffset, unwrapLongitudes } from './geo'

describe('antimeridian split', () => {
  it('does not emit a LineString that jumps more than 180° of longitude', () => {
    const path = greatCircle(-99, 39.5, 139.7, 35.7)
    const parts = splitAntimeridian(path)
    expect(parts.length).toBeGreaterThanOrEqual(1)
    for (const part of parts) {
      for (let i = 1; i < part.length; i++) {
        expect(Math.abs(part[i][0] - part[i - 1][0])).toBeLessThan(180)
      }
    }
  })

  it('unwraps a Pacific crossing into a monotonic longitude run', () => {
    const unwrapped = unwrapLongitudes(greatCircle(-150, 20, 170, 20))
    const lons = unwrapped.map((p) => p[0])
    const span = Math.max(...lons) - Math.min(...lons)
    expect(span).toBeLessThan(180)
  })
})

describe('slicePath', () => {
  it('returns the middle of a straight segment', () => {
    const pts: [number, number][] = [
      [0, 0],
      [10, 0],
      [20, 0],
    ]
    const mid = slicePath(pts, 0.25, 0.75)
    expect(mid[0][0]).toBeCloseTo(5, 5)
    expect(mid[mid.length - 1][0]).toBeCloseTo(15, 5)
  })
})

describe('tradeOffset', () => {
  it('puts export and import on opposite sides of the same corridor', () => {
    expect(tradeOffset('export', 0)).toBeGreaterThan(0)
    expect(tradeOffset('import', 0)).toBeLessThan(0)
    expect(tradeOffset('export', 0)).toBe(-tradeOffset('import', 0))
  })

  it('fans neighbouring corridors so they do not share a pixel lane', () => {
    expect(tradeOffset('export', 1)).not.toBe(tradeOffset('export', 0))
    expect(Math.abs(tradeOffset('export', 2) - tradeOffset('export', 0))).toBeGreaterThan(
      Math.abs(tradeOffset('export', 1) - tradeOffset('export', 0)),
    )
  })
})
