import { describe, expect, it } from 'vitest'
import { formatCountdown } from './hooks'

describe('formatCountdown', () => {
  const now = Date.parse('2026-08-16T12:00:00Z')

  it('drops the day segment inside 24 hours', () => {
    expect(formatCountdown(now + 3 * 3600_000 + 4 * 60_000 + 5000, now)).toBe('3h 4m 5s')
  })

  it('includes days beyond 24 hours', () => {
    expect(formatCountdown(now + 40 * 86400_000 + 3600_000, now)).toBe('40d 1h 0m 0s')
  })

  it('returns null once the target has passed', () => {
    expect(formatCountdown(now - 1000, now)).toBeNull()
    expect(formatCountdown(now, now)).toBeNull()
  })
})
