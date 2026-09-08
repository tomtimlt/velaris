import { describe, expect, it } from 'vitest'
import { svgMouseY } from './useHoverIndex'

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
