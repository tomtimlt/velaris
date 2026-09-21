import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8')

describe('assets-board x-follow (clipToHover)', () => {
  it('exposes HoverXClip from ChartFrame', () => {
    const frame = read('src/components/macro/chart/ChartFrame.tsx')
    expect(frame).toContain('export function HoverXClip')
    expect(frame).toContain('data-chart-x-follow="clip"')
    expect(frame).toContain('mouseX - plot.padding.left')
  })

  it('turns LineChart clipToHover on by default, without an isolate gate', () => {
    const line = read('src/components/macro/chart/LineChart.tsx')
    const vol = read('src/components/macro/panels/VolatilityPanel.tsx')
    const ccy = read('src/components/macro/CurrencyStrength.tsx')
    expect(line).toContain('clipToHover = true')
    expect(line).toContain('freeX: clipToHover')
    expect(line).toContain('HoverXClip')
    expect(line).toContain('squareMarker(hover.mouseX')
    expect(vol).not.toContain('clipToHover={isolated != null}')
    expect(ccy).not.toContain('clipToHover={isolated != null}')
  })

  it('reuses that clip on sparks, bars, crowding, COT and the vol cone', () => {
    const spark = read('src/components/macro/chart/Sparkline.tsx')
    const bars = read('src/components/macro/chart/BarChart.tsx')
    const crowding = read('src/components/cot/CrowdingChart.tsx')
    const cot = read('src/components/cot/CotDrawer.tsx')
    const cone = read('src/components/microstructure/AssetDrawer.tsx')

    for (const src of [spark, bars, crowding, cot, cone]) {
      expect(src).toContain('HoverXClip')
      expect(src).toContain('clipPath=')
      expect(src).toContain('freeX: true')
    }
    expect(spark).toContain('export function DualSparkline')
    expect(spark).toContain('squareMarker(hover.mouseX')
    expect(crowding).toContain('squareMarker(hover.mouseX')
    expect(cot).toContain('squareMarker(hover.mouseX')
    expect(cone).toContain('squareMarker(hover.mouseX')
  })

  it('leaves Highcharts /chart alone', () => {
    const options = read('src/components/chart/chartOptions.ts')
    const workspace = read('src/components/chart/ChartWorkspace.tsx')
    expect(options).not.toContain('HoverXClip')
    expect(options).not.toContain('clipToHover')
    expect(workspace).not.toContain('HoverXClip')
    expect(workspace).not.toContain('clipToHover')
  })
})
