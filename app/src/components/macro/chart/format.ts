/** Axis + tooltip formatting shared by every chart. */

/** IBM Plex Sans with tabular figures for SVG axis text. */
export const AXIS_FONT = {
  fontFamily: '"IBM Plex Sans", Inter, system-ui, sans-serif',
  fontVariantNumeric: 'tabular-nums',
} as const

/** "MON 12" — the x-axis label format used across daily series. */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  const wd = d.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()
  return `${wd} ${d.getDate()}`
}

/** "12 Aug" — for windows longer than a couple of weeks. */
export function dateLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** "Aug 26" — month + 2-digit year, for multi-year ranges. */
export function monthLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' })
}

/** "14:32" in the viewer's locale-independent 24h form. */
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export function timeLabel(at: string | number | Date): string {
  const d = new Date(at)
  return Number.isNaN(d.getTime()) ? '' : timeFmt.format(d)
}

/** Compact large numbers: 1.2K / 3.4M / 5.6B / 7.8T. */
export function compactNumber(v: number, digits = 1): string {
  const abs = Math.abs(v)
  if (abs >= 1e12) return `${(v / 1e12).toFixed(digits)}T`
  if (abs >= 1e9) return `${(v / 1e9).toFixed(digits)}B`
  if (abs >= 1e6) return `${(v / 1e6).toFixed(digits)}M`
  if (abs >= 1e3) return `${(v / 1e3).toFixed(digits)}K`
  return v.toFixed(abs < 10 && abs !== 0 ? digits : 0)
}

/** Percent with an explicit sign, e.g. "+1.23%". */
export function percent(v: number, digits = 2): string {
  return `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(digits)}%`
}

/** Units of the raw economic series — mirrors the Unit type in api/lib/fred.ts. */
export type Unit =
  | 'percent'
  | 'thousands'
  | 'persons'
  | 'usd'
  | 'musd'
  | 'busd'
  | 'meur'
  | 'mgbp'
  | 'index'

const CURRENCY_SYMBOL: Partial<Record<Unit, string>> = {
  usd: '$',
  musd: '$',
  busd: '$',
  meur: '€',
  mgbp: '£',
}

/** Multiplier taking a series value to its base unit (units, or units of currency). */
const SCALE: Partial<Record<Unit, number>> = {
  thousands: 1e3,
  musd: 1e6,
  busd: 1e9,
  meur: 1e6,
  mgbp: 1e6,
}

/**
 * Renders an economic value at a readable scale.
 *
 * Raw FRED numbers are unusable as-is: retail sales arrive as 763602 (millions
 * of dollars) and payrolls as -23 (thousands of persons). Both need their unit
 * applied before a trader can read them at a glance.
 */
export function formatIndicator(value: number, unit: Unit, digits = 1): string {
  if (unit === 'percent') return `${value.toFixed(digits)}%`
  if (unit === 'index') return value.toFixed(digits)
  if (unit === 'usd') return `$${value.toFixed(digits === 0 ? 2 : digits)}`

  const scale = SCALE[unit] ?? 1
  const symbol = CURRENCY_SYMBOL[unit] ?? ''
  const scaled = value * scale
  const sign = scaled < 0 ? '-' : ''
  return `${sign}${symbol}${compactNumber(Math.abs(scaled), 1)}`
}

/** Short unit caption for axes and legends. */
export function unitLabel(unit: Unit): string {
  switch (unit) {
    case 'percent':
      return '%'
    case 'thousands':
    case 'persons':
      return 'count'
    case 'usd':
    case 'musd':
    case 'busd':
      return 'USD'
    case 'meur':
      return 'EUR'
    case 'mgbp':
      return 'GBP'
    default:
      return 'index'
  }
}

/**
 * Picks which x indices get a label so they never overlap.
 * Always keeps the first and last index.
 */
export function labelIndices(count: number, maxLabels: number): number[] {
  if (count <= 0) return []
  if (count <= maxLabels) return Array.from({ length: count }, (_, i) => i)
  const stride = Math.ceil(count / maxLabels)
  const out: number[] = []
  for (let i = 0; i < count; i += stride) out.push(i)
  if (out[out.length - 1] !== count - 1) out.push(count - 1)
  return out
}

/**
 * Prefer sparse non-empty labels (e.g. Jan…Dec on a 365-day seasonal axis)
 * so ticks sit on the intended days instead of "4 Mar" from even sampling.
 */
export function axisLabelIndices(labels: string[], maxLabels: number): number[] {
  const filled = labels.flatMap((l, i) => (l.trim() ? [i] : []))
  if (filled.length > 0 && filled.length < labels.length) {
    if (filled.length <= maxLabels) return filled
    return labelIndices(filled.length, maxLabels).map(i => filled[i]!)
  }
  return labelIndices(labels.length, maxLabels)
}
