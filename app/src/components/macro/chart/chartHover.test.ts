import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')

describe('chart hover-follow primitive', () => {
  it('exposes the shared crosshair + capture overlay from ChartFrame', () => {
    const frame = read('src/components/macro/chart/ChartFrame.tsx')
    expect(frame).toContain('export function HoverCrosshair')
    expect(frame).toContain('export function HoverCapture')
    expect(frame).toContain('data-chart-hover="crosshair"')
    expect(frame).toContain('data-chart-hover="capture"')
  })

  it('wires DualSparkline, BarChart, Crowding, COT and the vol cone through that overlay', () => {
    const spark = read('src/components/macro/chart/Sparkline.tsx')
    const bars = read('src/components/macro/chart/BarChart.tsx')
    const crowding = read('src/components/cot/CrowdingChart.tsx')
    const cot = read('src/components/cot/CotDrawer.tsx')
    const cone = read('src/components/microstructure/AssetDrawer.tsx')
    const line = read('src/components/macro/chart/LineChart.tsx')
    const matrix = read('src/components/trend/MatrixTable.tsx')

    for (const src of [spark, bars, crowding, cot, cone]) {
      expect(src).toContain('useHoverIndex')
      expect(src).toContain('HoverCrosshair')
      expect(src).toContain('HoverCapture')
    }
    expect(spark).toContain('export function DualSparkline')
    expect(line).toContain('hover={{')
    expect(line).not.toContain('tooltip || onBandChange || clipToHover')
    expect(matrix).not.toContain('interactive={false}')
  })
})
