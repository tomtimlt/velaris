/**
 * Chart colors. Kept as CSS variables so Monitor / Macro World can restore
 * the Bloomberg navy/amber plot via `.theme-bloomberg`.
 */

/** Structural colors, mirroring the tokens in index.css. */
export const CHART = {
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)',
  axisText: 'var(--chart-axis-text)',
  marker: 'var(--chart-marker)',
  neutral: 'var(--chart-neutral)',
  up: 'var(--chart-up)',
  down: 'var(--chart-down)',
  warn: 'var(--chart-warn)',
  accent: 'var(--chart-accent)',
  isolate: 'var(--chart-isolate)',
  plotBg: 'var(--chart-plot-bg)',
} as const

/** Fixed currency colors — must match the ccy-* tokens. */
export const CCY_COLORS: Record<string, string> = {
  USD: 'rgb(var(--ccy-usd))',
  EUR: 'rgb(var(--ccy-eur))',
  JPY: 'rgb(var(--ccy-jpy))',
  GBP: 'rgb(var(--ccy-gbp))',
  CHF: 'rgb(var(--ccy-chf))',
  AUD: 'rgb(var(--ccy-aud))',
  CAD: 'rgb(var(--ccy-cad))',
  NZD: 'rgb(var(--ccy-nzd))',
}

/**
 * Categorical series colors for non-currency charts (indices, commodities,
 * crypto).
 */
export const SERIES_COLORS = [
  'var(--series-1)',
  'var(--series-2)',
  'var(--series-3)',
  'var(--series-4)',
  'var(--series-5)',
  'var(--series-6)',
  'var(--series-7)',
  'var(--series-8)',
] as const

/** Stable color for a series key: fixed map first, then round-robin by index. */
export function seriesColor(key: string, index: number): string {
  return CCY_COLORS[key] ?? SERIES_COLORS[index % SERIES_COLORS.length]
}
