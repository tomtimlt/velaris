import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { EASE, useMeasure } from '../utils'
import { CHART } from './palette'
import { AXIS_FONT, labelIndices } from './format'
import { linearDomain } from './scale'

export interface BarDatum {
  label: string
  value: number
}

export interface BarChartProps {
  data: BarDatum[]
  /** Colour bars by sign instead of using a single colour. */
  signed?: boolean
  color?: string
  /** Draw the value on top of each bar. */
  showValues?: boolean
  /** Draw x labels under the bars. */
  showLabels?: boolean
  maxLabels?: number
  format?: (v: number) => string
  gap?: number
  className?: string
}

/**
 * Vertical bars growing from a zero baseline.
 *
 * Serves the Seasonality distribution charts (signed, compact) and the
 * Interest Rates forward-rate chart (single colour, labelled).
 */
export default function BarChart({
  data,
  signed = true,
  color = CHART.up,
  showValues = false,
  showLabels = true,
  maxLabels = 12,
  format = (v) => v.toFixed(2),
  gap = 2,
  className,
}: BarChartProps) {
  const [ref, { width, height }] = useMeasure<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const reduce = useReducedMotion()

  const n = data.length
  const padB = showLabels ? 18 : 0
  const padT = showValues ? 16 : 4
  const plotH = Math.max(height - padB - padT, 0)
  const ready = width > 0 && plotH > 0 && n > 0

  const domain = linearDomain(
    data.map((d) => d.value),
    { pad: 0.08, tickCount: 2, anchorZero: true },
  )
  const span = domain.max - domain.min || 1
  const y = (v: number) => padT + (1 - (v - domain.min) / span) * plotH
  const zeroY = y(0)

  const slot = n > 0 ? width / n : 0
  const barW = Math.max(slot - gap, 1)
  const shown = showLabels ? labelIndices(n, maxLabels) : []

  return (
    <div ref={ref} className={cn('relative min-h-0 w-full flex-1', className)}>
      {ready && (
        <svg width={width} height={height} className="block">
          {/* navy plot background — Bloomberg's charts sit on dark navy, not black */}
          <rect x={0} y={padT} width={width} height={plotH} fill={CHART.plotBg} />
          <line x1={0} x2={width} y1={zeroY} y2={zeroY} stroke={CHART.grid} strokeWidth={1} />
          {data.map((d, i) => {
            const top = d.value >= 0 ? y(d.value) : zeroY
            const barH = Math.max(Math.abs(zeroY - y(d.value)), 1)
            const fill = signed ? (d.value >= 0 ? CHART.up : CHART.down) : color
            return (
              <g
                key={`${d.label}-${i}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <motion.rect
                  x={i * slot + gap / 2}
                  width={barW}
                  fill={fill}
                  className="neon-fill"
                  style={{ color: fill }}
                  opacity={hover != null && hover !== i ? 0.45 : 1}
                  initial={reduce ? false : { y: zeroY, height: 0 }}
                  animate={{ y: top, height: barH }}
                  transition={{ duration: 0.5, delay: Math.min(i * 0.015, 0.3), ease: EASE }}
                />
                {showValues && (
                  <text
                    x={i * slot + slot / 2}
                    y={top - 4}
                    textAnchor="middle"
                    fontSize={10}
                    fill={CHART.axisText}
                    style={AXIS_FONT}
                  >
                    {format(d.value)}
                  </text>
                )}
              </g>
            )
          })}
          {shown.map((i) => (
            <text
              key={`l-${i}`}
              x={i * slot + slot / 2}
              y={height - 5}
              textAnchor="middle"
              fontSize={11}
              fill={CHART.axisText}
              style={AXIS_FONT}
            >
              {data[i].label}
            </text>
          ))}
        </svg>
      )}
      {hover != null && data[hover] && (
        <div className="tnum pointer-events-none absolute left-0 top-0 border border-border-strong bg-bg-panel-raised px-2 py-1 text-mono-sm text-text-primary">
          {data[hover].label} · {format(data[hover].value)}
        </div>
      )}
    </div>
  )
}
