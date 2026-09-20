import { describe, expect, it } from 'vitest'
import { compactNumber, formatIndicator, axisLabelIndices, labelIndices, percent } from './format'

describe('compactNumber', () => {
  it('scales through K, M, B and T', () => {
    expect(compactNumber(950)).toBe('950')
    expect(compactNumber(1_500)).toBe('1.5K')
    expect(compactNumber(2_400_000)).toBe('2.4M')
    expect(compactNumber(7_630_000_000)).toBe('7.6B')
    expect(compactNumber(2.3e13)).toBe('23.0T')
  })
})

describe('formatIndicator', () => {
  it('renders percentages with their sign preserved', () => {
    expect(formatIndicator(3.3038, 'percent', 1)).toBe('3.3%')
    expect(formatIndicator(-0.2, 'percent', 1)).toBe('-0.2%')
  })

  it('applies the thousands scale to payroll-style series', () => {
    // PAYEMS is published in thousands of persons: -23 means -23,000 jobs.
    expect(formatIndicator(-23, 'thousands')).toBe('-23.0K')
  })

  it('applies the millions-of-dollars scale to retail sales', () => {
    // RSAFS arrives as 763602 (millions), which is $763.6B.
    expect(formatIndicator(763602, 'musd')).toBe('$763.6B')
    expect(formatIndicator(-4470, 'musd')).toBe('-$4.5B')
  })

  it('handles billions-of-dollars series', () => {
    expect(formatIndicator(23000, 'busd')).toBe('$23.0T')
  })

  it('leaves index levels unscaled', () => {
    expect(formatIndicator(103.4, 'index', 1)).toBe('103.4')
  })

  it('formats per-unit dollar values', () => {
    expect(formatIndicator(36.24, 'usd', 2)).toBe('$36.24')
  })

  it('uses the right currency symbol for euro and sterling series', () => {
    expect(formatIndicator(3_000_000, 'meur')).toBe('€3.0T')
    expect(formatIndicator(500_000, 'mgbp')).toBe('£500.0B')
  })
})

describe('percent', () => {
  it('always carries an explicit sign', () => {
    expect(percent(1.234)).toBe('+1.23%')
    expect(percent(-1.234)).toBe('-1.23%')
  })
})

describe('labelIndices', () => {
  it('returns every index when they all fit', () => {
    expect(labelIndices(4, 8)).toEqual([0, 1, 2, 3])
  })

  it('thins the set but always keeps the first and last', () => {
    const out = labelIndices(100, 5)
    expect(out[0]).toBe(0)
    expect(out[out.length - 1]).toBe(99)
    expect(out.length).toBeLessThanOrEqual(6)
  })

  it('handles an empty series', () => {
    expect(labelIndices(0, 5)).toEqual([])
  })
})

describe('axisLabelIndices', () => {
  it('keeps sparse month ticks on their real indices', () => {
    const labels = Array.from({ length: 365 }, () => '')
    labels[0] = 'Jan'
    labels[31] = 'Feb'
    labels[59] = 'Mar'
    expect(axisLabelIndices(labels, 12)).toEqual([0, 31, 59])
  })

  it('falls back to even sampling when every point is labelled', () => {
    expect(axisLabelIndices(['a', 'b', 'c', 'd'], 8)).toEqual([0, 1, 2, 3])
  })
})
