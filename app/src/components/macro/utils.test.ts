import { describe, expect, it } from 'vitest'
import { formatSigned } from './utils'

describe('formatSigned', () => {
  it('signs a real move', () => {
    expect(formatSigned(2.5, 1)).toBe('+2.5')
    expect(formatSigned(-2.5, 1)).toBe('-2.5')
  })

  it('leaves zero unsigned', () => {
    expect(formatSigned(0, 1)).toBe('0.0')
    expect(formatSigned(-0, 1)).toBe('0.0')
  })

  it('treats a value that rounds to zero as zero', () => {
    // Displaying "+0.0" for 0.04 asserts a rise the reader cannot see.
    expect(formatSigned(0.04, 1)).toBe('0.0')
    expect(formatSigned(-0.04, 1)).toBe('0.0')
  })

  it('still signs the smallest visible move', () => {
    expect(formatSigned(0.05, 1)).toBe('+0.1')
    expect(formatSigned(-0.05, 1)).toBe('-0.1')
  })

  it('defaults to two digits', () => {
    expect(formatSigned(1.234)).toBe('+1.23')
  })
})
