import { useId, useMemo } from 'react'
import { useMeasure } from '@/components/macro/utils'
import ChartTooltip, { TooltipHeader, TooltipRow } from '@/components/macro/chart/ChartTooltip'
import { HoverCapture, HoverCrosshair, HoverXClip } from '@/components/macro/chart/ChartFrame'
import { AXIS_FONT } from '@/components/macro/chart/format'
import { squareMarker } from '@/components/macro/chart/path'
import { createPlot, floatIndexAt, lerpAt } from '@/components/macro/chart/scale'
import { useHoverIndex } from '@/components/macro/chart/useHoverIndex'
import { mmYy, type CotClassPulse } from './shared'

const PAD = { top: 14, right: 42, bottom: 24, left: 36 }
const CROWD = '#FFCC00'
const BIAS = '#9B7ED9'

interface CrowdingChartProps {
  pulse: CotClassPulse | null
}

export default function CrowdingChart({ pulse }: CrowdingChartProps) {
  const [ref, { width, height }] = useMeasure<HTMLDivElement>()
  const hist = pulse?.history ?? []
  const n = hist.length

  const plot = createPlot(width, height, n, { min: 0, max: 100 }, PAD)
  const hover = useHoverIndex(plot)
  const uid = useId().replace(/:/g, '')
  const follow = hover.index != null
  const t = follow ? floatIndexAt(hover.mouseX - PAD.left, plot.plotW, n) : 0
  const crowdTip = follow ? lerpAt(hist.map((p) => p.crowding), t) : 0
  const biasTip = follow ? lerpAt(hist.map((p) => p.bias), t) : 0
  const followHover = { ...hover, freeX: true }

  const yC = (v: number) => plot.y(v)
  const yB = (v: number) => PAD.top + plot.plotH - ((v + 1) / 2) * plot.plotH

  const crowdLine = hist
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${plot.x(i).toFixed(1)},${yC(p.crowding).toFixed(1)}`)
    .join(' ')
  const biasLine = hist
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${plot.x(i).toFixed(1)},${yB(p.bias).toFixed(1)}`)
    .join(' ')

  const xTicks = useMemo(() => {
    if (n === 0) return []
    const max = 7
    const step = Math.max(1, Math.ceil((n - 1) / (max - 1)))
    const ticks: number[] = []
    for (let i = 0; i < n; i += step) ticks.push(i)
    if (ticks[ticks.length - 1] !== n - 1) ticks.push(n - 1)
    return ticks
  }, [n])

  const point = hover.index != null ? hist[hover.index] : null

  return (
    <div ref={ref} className="relative min-h-0 min-w-0 flex-1">
      {plot.ready && (
        <svg width={width} height={height} className="overflow-visible">
          <rect
            x={PAD.left}
            y={yC(100)}
            width={plot.plotW}
            height={yC(50) - yC(100)}
            fill="rgb(var(--down) / 0.08)"
          />
          {[0, 25, 50, 75, 100].map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={PAD.left + plot.plotW}
                y1={yC(t)}
                y2={yC(t)}
                stroke="#1E1E24"
                strokeWidth={1}
              />
              <text x={PAD.left - 6} y={yC(t) + 3} textAnchor="end" fontSize={9} fill="#9A9AA8" style={AXIS_FONT}>
                {t}
              </text>
            </g>
          ))}
          {[-1, -0.5, 0, 0.5, 1].map((t) => (
            <text
              key={t}
              x={PAD.left + plot.plotW + 6}
              y={yB(t) + 3}
              fontSize={9}
              fill="#9A9AA8"
              style={AXIS_FONT}
            >
              {t > 0 ? `+${t.toFixed(1)}` : t.toFixed(1)}
            </text>
          ))}
          <line
            x1={PAD.left}
            x2={PAD.left + plot.plotW}
            y1={yB(0)}
            y2={yB(0)}
            stroke="#33333C"
            strokeDasharray="3 3"
          />
          <defs>
            <HoverXClip id={`${uid}-hover-clip`} plot={plot} mouseX={hover.mouseX} active={follow} />
          </defs>
          <g clipPath={follow ? `url(#${uid}-hover-clip)` : undefined}>
            <path d={crowdLine} fill="none" stroke={CROWD} strokeWidth={1.6} />
            <path d={biasLine} fill="none" stroke={BIAS} strokeWidth={1.6} />
          </g>
          {xTicks.map((i) => (
            <text
              key={i}
              x={plot.x(i)}
              y={height - 6}
              textAnchor="middle"
              fontSize={9}
              fill="#9A9AA8"
              style={AXIS_FONT}
            >
              {mmYy(hist[i].date)}
            </text>
          ))}
          <HoverCrosshair plot={plot} hover={followHover} />
          {follow && (
            <g pointerEvents="none">
              <rect {...squareMarker(hover.mouseX, yC(crowdTip), 5)} fill={CROWD} />
              <rect {...squareMarker(hover.mouseX, yB(biasTip), 5)} fill={BIAS} />
            </g>
          )}
          <HoverCapture plot={plot} hover={hover} />
        </svg>
      )}
      {pulse && (
        <div className="pointer-events-none absolute right-12 top-2 flex items-center gap-3 text-mono-sm text-text-secondary">
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-3" style={{ background: CROWD }} />
            Crowding %
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-3" style={{ background: BIAS }} />
            Net Bias
          </span>
        </div>
      )}
      {point && plot.ready && (
        <ChartTooltip anchorX={hover.mouseX} containerWidth={width} top={PAD.top}>
          <TooltipHeader>{mmYy(point.date)}</TooltipHeader>
          <TooltipRow color={CROWD} label="Crowding" value={`${crowdTip.toFixed(1)}%`} />
          <TooltipRow
            color={BIAS}
            label="Bias"
            value={biasTip >= 0 ? `+${biasTip.toFixed(2)}` : biasTip.toFixed(2)}
          />
        </ChartTooltip>
      )}
    </div>
  )
}
