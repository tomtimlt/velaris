import { describe, expect, it } from 'vitest'
import { formatCountdown, resolveCatalogueSelection } from './hooks'

describe('formatCountdown', () => {
  const now = Date.parse('2026-08-16T12:00:00Z')

  it('drops the day segment inside 24 hours', () => {
    expect(formatCountdown(now + 3 * 3600_000 + 4 * 60_000 + 5000, now)).toBe('03h 04m 05s')
  })

  it('includes days beyond 24 hours', () => {
    expect(formatCountdown(now + 40 * 86400_000 + 3600_000, now)).toBe('40d 01h 00m 00s')
    expect(formatCountdown(now + 9 * 86400_000, now)).toBe('09d 00h 00m 00s')
  })

  it('returns null once the target has passed', () => {
    expect(formatCountdown(now - 1000, now)).toBeNull()
    expect(formatCountdown(now, now)).toBeNull()
  })
})

describe('resolveCatalogueSelection', () => {
  const ea = ['ea-cpi', 'ea-unrate', 'ea-gdp', 'ea-rate']
  const overview = ['ea-cpi', 'ea-unrate']

  it('keeps the current indicator when it belongs to the catalogue', () => {
    expect(resolveCatalogueSelection('ea-unrate', ea, overview)).toBe('ea-unrate')
  })

  it('jumps to the first overview card when the persisted id is from another country', () => {
    expect(resolveCatalogueSelection('us-cpi', ea, overview)).toBe('ea-cpi')
  })

  it('falls back to the first library id when overview is empty', () => {
    expect(resolveCatalogueSelection('us-cpi', ea, [])).toBe('ea-cpi')
  })

  it('leaves the value untouched while the catalogue has not arrived', () => {
    expect(resolveCatalogueSelection('us-cpi', [])).toBe('us-cpi')
    expect(resolveCatalogueSelection('', [])).toBe('')
  })
})
