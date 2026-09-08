import { useMemo } from 'react'
import ChartFrame from './ChartFrame'
import { CHART, SERIES_COLORS } from './palette'
import { linePathGapped } from './path'
import { createPlot, DEFAULT_PADDING, linearDomain, type Domain } from './scale'
import { useHoverIndex } from './useHoverIndex'
import { plotWithBand, type Band } from './candle'

export type PaneStudy = {
  id: string
  name: string
  domain?: [number, number]
  levels?: number[]
  outputs: {
    key: string
    label: string
    kind: 'line' | 'band' | 'histogram' | 'cloud'
    values: (number | null)[]
  }[]
}

export interface IndicatorPaneProps {
  study: PaneStudy
  band: Band
  width: number
  height: number
  hoverIndex: number | null
  onHoverIndex: (index: number | null) => void
}

function paneDomain(study: PaneStudy, values: number[]): Domain {
  if (study.domain) {
    const [min, max] = study.domain
    const ticks = [...new Set([min, ...(study.levels ?? []), max])].sort((a, b) => a - b)
    return { min, max, ticks }
  }
  const hasNeg = values.some((v) => v < 0)
  const hasPos = values.some((v) => v > 0)
  return linearDomain(values, { pad: 0.12, tickCount: 3, anchorZero: hasNeg && hasPos })
}

/**
 * One oscillator under the price pane. Uses the same `band` as the candles
 * so the crosshair cannot land on two different bars.
 */
export default function IndicatorPane({
  study,
  band,
  width,
  height,
  hoverIndex,
  onHoverIndex,
}: IndicatorPaneProps) {
  const n = study.outputs[0]?.values.length ?? 0
  const finite = useMemo(
    () => study.outputs.flatMap((o) => o.values.filter((v): v is number => v != null)),
    [study],
  )
  const domain = useMemo(() => paneDomain(study, finite), [study, finite])
  const pad = { ...DEFAULT_PADDING, top: 6, bottom: 4 }
  const base = createPlot(width, height, n, domain, pad)
  const plot = plotWithBand(base, band)
  const hover = useHoverIndex(plot, { index: hoverIndex, onIndex: onHoverIndex })

  if (n < 2 || width < 8 || height < 8 || !plot.ready) return null

  const yFmt = (v: number) =>
    Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)

  return (
    <div className="relative h-full w-full">
      <span className="pointer-events-none absolute left-2 top-1 z-10 text-mono-sm text-text-secondary">
        {study.name}
      </span>
      <ChartFrame
        plot={plot}
        domain={domain}
        yFormat={yFmt}
        zeroLine={domain.min < 0 && domain.max > 0}
        hover={hover}
        hoverLabels
      >
        {(study.levels ?? []).map((lv) => (
          <line
            key={lv}
            x1={pad.left}
            x2={pad.left + plot.plotW}
            y1={plot.y(lv)}
            y2={plot.y(lv)}
            stroke={CHART.axis}
            strokeWidth={1}
            strokeDasharray="3 3"
            opacity={0.7}
          />
        ))}
        {study.outputs.map((o, i) => {
          const color = SERIES_COLORS[i % SERIES_COLORS.length]
          if (o.kind === 'histogram') {
            const zero = plot.y(0)
            return (
              <g key={o.key}>
                {o.values.map((v, idx) => {
                  if (v == null) return null
                  const yv = plot.y(v)
                  const top = Math.min(zero, yv)
                  const h = Math.max(Math.abs(zero - yv), 1)
                  return (
                    <rect
                      key={idx}
                      x={band.center(idx) - band.bodyW / 2}
                      y={top}
                      width={band.bodyW}
                      height={h}
                      fill={v >= 0 ? CHART.up : CHART.down}
                      opacity={0.75}
                    />
                  )
                })}
              </g>
            )
          }
          return (
            <path
              key={o.key}
              d={linePathGapped(o.values, plot.x, plot.y)}
              fill="none"
              stroke={color}
              strokeWidth={1.25}
            />
          )
        })}
      </ChartFrame>
    </div>
  )
}
