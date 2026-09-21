import { describe, expect, it } from 'vitest'
import { donutShareFromCenter } from './WinRateDonut'

describe('donutShareFromCenter', () => {
  it('starts at twelve o\'clock and runs clockwise', () => {
    expect(donutShareFromCenter(0, -10)).toBeCloseTo(0)
    expect(donutShareFromCenter(10, 0)).toBeCloseTo(0.25)
    expect(donutShareFromCenter(0, 10)).toBeCloseTo(0.5)
    expect(donutShareFromCenter(-10, 0)).toBeCloseTo(0.75)
  })
})
