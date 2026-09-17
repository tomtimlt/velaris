import { useMemo } from 'react'
import { useMeasure } from '@/components/macro/utils'
import { AXIS_FONT } from '@/components/macro/chart/format'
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

  const plot = useMemo(() => {
    const w = Math.max(0, width - PAD.left - PAD.right)
    const h = Math.max(0, height - PAD.top - PAD.bottom)
    const x = (i: number) => PAD.left + (n <= 1 ? w / 2 : (i / (n - 1)) * w)
    const yC = (v: number) => PAD.top + h - (v / 100) * h
    const yB = (v: number) => PAD.top + h - ((v + 1) / 2) * h
    return { w, h, x, yC, yB, ready: width > 40 && height > 40 && n > 1 }
  }, [width, height, n])

  const crowdLine = hist.map((p, i) => `${i === 0 ? 'M' : 'L'}${plot.x(i).toFixed(1)},${plot.yC(p.crowding).toFixed(1)}`).join(' ')
  const biasLine = hist.map((p, i) => `${i === 0 ? 'M' : 'L'}${plot.x(i).toFixed(1)},${plot.yB(p.bias).toFixed(1)}`).join(' ')

  const xTicks = useMemo(() => {
    if (n === 0) return []
    const max = 7
    const step = Math.max(1, Math.ceil((n - 1) / (max - 1)))
    const ticks: number[] = []
    for (let i = 0; i < n; i += step) ticks.push(i)
    if (ticks[ticks.length - 1] !== n - 1) ticks.push(n - 1)
    return ticks
  }, [n])

  return (
    <div ref={ref} className="relative min-h-0 min-w-0 flex-1">
      {plot.ready && (
        <svg width={width} height={height} className="overflow-visible">
          <rect
            x={PAD.left}
            y={plot.yC(100)}
            width={plot.w}
            height={plot.yC(50) - plot.yC(100)}
            fill="rgb(var(--down) / 0.08)"
          />
          {[0, 25, 50, 75, 100].map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={PAD.left + plot.w}
                y1={plot.yC(t)}
                y2={plot.yC(t)}
                stroke="#1E1E24"
                strokeWidth={1}
              />
              <text x={PAD.left - 6} y={plot.yC(t) + 3} textAnchor="end" fontSize={9} fill="#9A9AA8" style={AXIS_FONT}>
                {t}
              </text>
            </g>
          ))}
          {[-1, -0.5, 0, 0.5, 1].map((t) => (
            <text
              key={t}
              x={PAD.left + plot.w + 6}
              y={plot.yB(t) + 3}
              fontSize={9}
              fill="#9A9AA8"
              style={AXIS_FONT}
            >
              {t > 0 ? `+${t.toFixed(1)}` : t.toFixed(1)}
            </text>
          ))}
          <line
            x1={PAD.left}
            x2={PAD.left + plot.w}
            y1={plot.yB(0)}
            y2={plot.yB(0)}
            stroke="#33333C"
            strokeDasharray="3 3"
          />
          <path d={crowdLine} fill="none" stroke={CROWD} strokeWidth={1.6} />
          <path d={biasLine} fill="none" stroke={BIAS} strokeWidth={1.6} />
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
    </div>
  )
}
