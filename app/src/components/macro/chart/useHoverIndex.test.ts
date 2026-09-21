import { describe, expect, it } from 'vitest'
import { plotRelative, svgMouseX, svgMouseY } from './useHoverIndex'

describe('svgMouseY', () => {
  it('shifts plot-relative Y into SVG space by padding.top', () => {
    expect(svgMouseY(0, 8, 100)).toBe(8)
    expect(svgMouseY(50, 8, 100)).toBe(58)
    expect(svgMouseY(100, 8, 100)).toBe(108)
  })

  it('clamps to the plot before adding padding so the crosshair can reach the top', () => {
    expect(svgMouseY(-4, 8, 100)).toBe(8)
    expect(svgMouseY(140, 8, 100)).toBe(108)
  })
})

describe('svgMouseX', () => {
  it('shifts plot-relative X into SVG space by padding.left', () => {
    expect(svgMouseX(0, 8, 200)).toBe(8)
    expect(svgMouseX(100, 8, 200)).toBe(108)
    expect(svgMouseX(200, 8, 200)).toBe(208)
  })

  it('clamps to the plot before adding padding', () => {
    expect(svgMouseX(-4, 8, 200)).toBe(8)
    expect(svgMouseX(400, 8, 200)).toBe(208)
  })
})

describe('plotRelative', () => {
  it('is identity when the capture rect matches the plot', () => {
    expect(plotRelative(50, 200, 200)).toBe(50)
  })

  it('scales CSS offsets into viewBox units', () => {
    expect(plotRelative(50, 100, 320)).toBe(160)
  })

  it('returns 0 when the capture rect has no size', () => {
    expect(plotRelative(10, 0, 200)).toBe(0)
  })
})
