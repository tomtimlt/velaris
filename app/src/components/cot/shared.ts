import type { inferRouterOutputs } from '@trpc/server'
import type { AppRouter } from '../../../api/router'

type Outputs = inferRouterOutputs<AppRouter>
export type CotOverviewData = Outputs['positioning']['cotOverview']
export type CotClassPulse = CotOverviewData['classes'][number]
export type CotTableRow = CotOverviewData['rows'][number]
export type ExtremeTag = CotTableRow['extreme']
export type FlowTag = CotTableRow['flow']
export type ReversalTag = CotTableRow['reversal']
export type RiskTag = CotClassPulse['risk']
export type CotYears = 1 | 2 | 3 | 5

export const CLASS_ORDER = ['forex', 'metals', 'energy', 'index', 'crypto'] as const
export type CotClass = (typeof CLASS_ORDER)[number]

export const CLASS_LABEL: Record<string, string> = {
  forex: 'FOREX',
  metals: 'METALS',
  energy: 'ENERGY',
  index: 'INDEX',
  crypto: 'CRYPTO',
}

export function mmYy(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yy = String(d.getFullYear()).slice(2)
  return `${mm}/${yy}`
}

export function formatInt(n: number): string {
  const abs = Math.abs(Math.round(n))
  const body = abs.toLocaleString('en-US')
  if (Math.round(n) === 0) return '0'
  return `${n > 0 ? '+' : '−'}${body}`
}

export function netLongBg(v: number): string {
  const t = Math.min(1, Math.abs(v - 50) / 50)
  const a = (0.08 + t * 0.32).toFixed(3)
  return v >= 50 ? `rgba(16,185,129,${a})` : `rgba(220,38,38,${a})`
}

export function extremeStyle(tag: ExtremeTag, entered: boolean): string {
  const filled = entered || tag.startsWith('CRWD')
  switch (tag) {
    case 'CRWD LONG':
    case 'CRWD SHORT':
      return 'bg-down text-white'
    case 'ELEV LONG':
    case 'ELEV SHORT':
      return filled
        ? 'bg-warn text-bg-app'
        : 'border border-warn text-warn'
    default:
      return 'border border-border-strong text-text-secondary'
  }
}

export function flowStyle(tag: FlowTag): string {
  switch (tag) {
    case 'Long Build':
      return 'border border-up text-up'
    case 'Short Cover':
      return 'border border-up/60 text-up'
    case 'Short Build':
      return 'border border-down text-down'
    case 'Long Liq':
      return 'border border-warn text-warn'
    default:
      return 'border border-border-strong text-text-secondary'
  }
}

export function reversalStyle(tag: ReversalTag): string {
  switch (tag) {
    case 'HIGH':
      return 'border border-down text-down'
    case 'MEDIUM':
      return 'border border-warn text-warn'
    default:
      return 'border border-border-strong text-text-secondary'
  }
}

export function riskStyle(tag: RiskTag): string {
  switch (tag) {
    case 'ELEVATED':
      return 'bg-down/20 text-down'
    case 'MODERATE':
      return 'bg-warn/15 text-warn'
    default:
      return 'bg-bg-input text-text-secondary'
  }
}

export function biasColor(v: number): string {
  if (v > 0.05) return 'rgb(var(--up))'
  if (v < -0.05) return 'rgb(var(--down))'
  return '#A3A3A3'
}

export function dirGlyph(v: number): string {
  if (v > 0.05) return '▲'
  if (v < -0.05) return '▼'
  return '—'
}
