import { describe, expect, it } from 'vitest'
import { bowPath, greatCircle, slicePath, splitAntimeridian, unwrapLongitudes } from './geo'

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

describe('bowPath', () => {
  const straight: [number, number][] = [[0, 0], [5, 0], [10, 0]]

  it('leaves both endpoints untouched', () => {
    const bowed = bowPath(straight, 1, 0.2)
    expect(bowed[0]).toEqual(straight[0])
    expect(bowed[bowed.length - 1]).toEqual(straight[straight.length - 1])
  })

  it('displaces the midpoint perpendicular to the chord', () => {
    const bowed = bowPath(straight, 1, 0.2)
    expect(bowed[1][0]).toBeCloseTo(5, 5) // no drift along the chord
    expect(Math.abs(bowed[1][1])).toBeGreaterThan(0) // pushed off it
  })

  it('sends opposite signs to opposite sides, same distance', () => {
    const a = bowPath(straight, 1, 0.2)
    const b = bowPath(straight, -1, 0.2)
    expect(a[1][1]).toBeCloseTo(-b[1][1], 10)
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
