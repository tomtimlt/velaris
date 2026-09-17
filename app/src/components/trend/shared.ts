import type { inferRouterOutputs } from '@trpc/server'
import type { AppRouter } from '../../../api/router'

type Outputs = inferRouterOutputs<AppRouter>
export type TrendMatrix = Outputs['trend']['matrix']
export type TrendRow = TrendMatrix['rows'][number]
export type TrendCategory = TrendRow['categories'][number]
export type TrendFactor = TrendCategory['factors'][number]
export type TrendClass = TrendRow['klass']
export type Verdict = TrendRow['verdict']

export const CLASS_COLOR: Record<string, string> = {
  FX: '#6D9EA2',
  INDEX: '#7A6A9A',
  METALS: '#A89050',
  COMMODITY: '#D96413',
  CRYPTO: '#CC9C07',
}

export const CLASS_SHORT: Record<string, string> = {
  FX: 'FX',
  INDEX: 'IND',
  METALS: 'MET',
  COMMODITY: 'CMD',
  CRYPTO: 'CRY',
}

export function classColor(klass: string): string {
  return CLASS_COLOR[klass] ?? '#9A9AA8'
}

export function signedColor(n: number): string {
  if (n > 0) return 'rgb(var(--up))'
  if (n < 0) return 'rgb(var(--down))'
  return '#A3A3A3'
}

export function formatScore(n: number): string {
  const abs = Math.abs(n).toFixed(1)
  return n > 0 ? `+${abs}` : n < 0 ? `−${abs}` : '0.0'
}

export function formatVel(n: number): string {
  const abs = Math.abs(n).toFixed(1)
  return n > 0 ? `+${abs}` : n < 0 ? `−${abs}` : '0.0'
}

export function verdictColor(score: number): string {
  return signedColor(Math.abs(score) < 20 ? 0 : score)
}

const CC_FLAG: Record<string, string> = {
  USD: 'US',
  EUR: 'EU',
  JPY: 'JP',
  GBP: 'GB',
  CHF: 'CH',
  AUD: 'AU',
  CAD: 'CA',
  NZD: 'NZ',
}

export function pairFlags(key: string): [string, string] | null {
  if (key.length !== 6) return null
  const a = CC_FLAG[key.slice(0, 3)]
  const b = CC_FLAG[key.slice(3, 6)]
  if (!a || !b) return null
  return [a, b]
}
