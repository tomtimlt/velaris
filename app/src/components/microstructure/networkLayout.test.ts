import { describe, expect, it } from 'vitest'
import {
  chordSpacing,
  labelFontSize,
  layoutNetwork,
  NODE_MARGIN,
  NODE_R_MAX,
  R_MAX,
  type LayoutNode,
} from './networkLayout'

function fxCluster(n: number, klass = 'forex'): LayoutNode[] {
  return Array.from({ length: n }, (_, i) => ({
    key: `${klass}${String(i).padStart(2, '0')}`,
    klass,
    vol: 10 + (i % 5),
  }))
}

describe('layoutNetwork', () => {
  it('puts the most populated class on the outer ring', () => {
    const nodes: LayoutNode[] = [
      ...fxCluster(28, 'forex'),
      ...fxCluster(4, 'equities'),
      ...fxCluster(4, 'commodities'),
      ...fxCluster(2, 'crypto'),
    ]
    const pos = layoutNetwork(nodes)
    const forexR = pos.get('forex00')!.radius
    const cryptoR = pos.get('crypto00')!.radius
    expect(forexR).toBeGreaterThan(cryptoR)
    expect(forexR).toBeLessThanOrEqual(R_MAX + 1e-6)
  })

  it('keeps FX nodes from overlapping at rMax', () => {
    const nodes = fxCluster(28, 'forex')
    const pos = layoutNetwork(nodes)
    const radius = pos.get('forex00')!.radius
    expect(chordSpacing(28, radius)).toBeGreaterThanOrEqual(2 * NODE_R_MAX + NODE_MARGIN - 0.5)
  })

  it('sizes radii from the full universe so a class filter does not inflate remaining nodes', () => {
    const universe: LayoutNode[] = [
      { key: 'EURUSD', klass: 'forex', vol: 80 },
      { key: 'BTCUSD', klass: 'crypto', vol: 20 },
    ]
    const cryptoOnly = universe.filter((n) => n.klass === 'crypto')
    const isolated = layoutNetwork(cryptoOnly, cryptoOnly).get('BTCUSD')!.r
    const comparable = layoutNetwork(cryptoOnly, universe).get('BTCUSD')!.r
    expect(comparable).toBeLessThan(isolated)
  })
})

describe('labelFontSize', () => {
  it('counter-scales with zoom so on-screen size stays constant', () => {
    expect(labelFontSize(false, 1)).toBe(12)
    expect(labelFontSize(false, 5)).toBeCloseTo(2.4)
    expect(labelFontSize(true, 5)).toBeCloseTo(2.7)
  })
})
