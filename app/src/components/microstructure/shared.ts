import type { inferRouterOutputs } from '@trpc/server'
import type { AppRouter } from '../../../api/router'

type Outputs = inferRouterOutputs<AppRouter>

export type VolRegimeData = Outputs['microstructure']['volRegime']
export type NetworkData = Outputs['microstructure']['network']
export type VolRow = VolRegimeData['rows'][number]
export type VolCone = VolRegimeData['cones'][string]
export type NetworkLink = NetworkData['links'][number]
export type NetworkLead = NetworkData['leads'][number]
export type NetworkNode = NetworkData['nodes'][number]

export type VolBand = 'compressed' | 'low' | 'normal' | 'elevated' | 'stretched'

export const VOL_BANDS: VolBand[] = ['compressed', 'low', 'normal', 'elevated', 'stretched']

export const BAND_LABEL: Record<VolBand, string> = {
  compressed: 'COMPRESSED',
  low: 'LOW',
  normal: 'NORMAL',
  elevated: 'ELEVATED',
  stretched: 'STRETCHED',
}

export const HORIZONS = ['5d', '21d', '63d', '252d'] as const
export type HorizonKey = (typeof HORIZONS)[number]

/** Hawkline class colors mapped onto the four classes of the local catalogue. */
export const CLASS_COLOR: Record<string, string> = {
  forex: '#6D9EA2',
  equities: '#7A6A9A',
  commodities: '#D96413',
  crypto: '#CC9C07',
}

export const CLASS_LABEL: Record<string, string> = {
  forex: 'FX',
  equities: 'INDEX',
  commodities: 'COMDTY',
  crypto: 'CRYPTO',
}

export function classColor(klass: string): string {
  return CLASS_COLOR[klass] ?? '#9A9AA8'
}

export function classLabel(klass: string): string {
  return CLASS_LABEL[klass] ?? klass.toUpperCase()
}

/** Cell tint: blues under p35, neutral in the middle band, reds above p65. */
export function cellBackground(pct: number): string {
  if (pct < 35) {
    const t = (35 - pct) / 35
    return `rgba(51,153,255,${(0.1 + t * 0.28).toFixed(3)})`
  }
  if (pct > 65) {
    const t = (pct - 65) / 35
    return `rgb(var(--down) / ${(0.1 + t * 0.3).toFixed(3)})`
  }
  return 'rgba(255,255,255,0.02)'
}

export function bandTextColor(band: VolBand): string {
  switch (band) {
    case 'compressed':
      return '#66B2FF'
    case 'low':
      return '#99C2E8'
    case 'elevated':
      return '#FF7A66'
    case 'stretched':
      return 'rgb(var(--down))'
    default:
      return '#9A9AA8'
  }
}

/** Signed partial-correlation color: green co-movement, red hedge. */
export function rhoColor(v: number): string {
  return v >= 0 ? 'rgb(var(--up))' : 'rgb(var(--down))'
}

export function formatRho(v: number): string {
  return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`
}

/** "15:04Z" UTC stamp for the live-computed network. */
export function formatUtc(at?: string | number | null): string | null {
  if (at == null) return null
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return null
  return `${d.toISOString().slice(11, 16)}Z`
}
