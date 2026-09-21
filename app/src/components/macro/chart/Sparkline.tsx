import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { EASE, useMeasure } from '../utils'
import { HoverCapture, HoverCrosshair } from './ChartFrame'
import { CHART } from './palette'
import { areaPath, linePath, squareMarker, stepPath } from './path'
import { createPlot, linearDomain, ZERO_PADDING } from './scale'
import { useHoverIndex } from './useHoverIndex'

export interface SparkPoint {
  label: string
  value: number
}

export interface SparklineProps {
  data: SparkPoint[]
  color?: string
  /** Fill under the line. */
  area?: boolean
  variant?: 'line' | 'step'
  /** Dashed reference line at this value, e.g. 50 for a 0-100 score. */
  baseline?: number | null
  /** Hover crosshair + inline tooltip. */
  interactive?: boolean
  format?: (v: number) => string
  className?: string
}

/**
 * Compact trend line with no axes — used in list rows, cards and under the
 * risk score. For a full chart with axes use LineChart.
 */
export default function Sparkline({
  data,
  color = CHART.neutral,
  area = true,
  variant = 'line',
  baseline = null,
  interactive = true,
  format = (v) => v.toFixed(2),
  className,
}: SparklineProps) {
  const [ref, { width, height }] = useMeasure<HTMLDivElement>()
  const reduce = useReducedMotion()

  const n = data.length
  const values = data.map((d) => d.value)
  const domain = linearDomain(values, { pad: 0.08, tickCount: 2 })
  const plot = createPlot(width, height, n, domain, ZERO_PADDING)
  const hover = useHoverIndex(plot)
  const ready = plot.ready
  const build = variant === 'step' ? stepPath : linePath
  const point = hover.index != null ? data[hover.index] : null

  return (
    <div ref={ref} className={cn('relative h-16 w-full', className)}>
      {ready && (
        <svg width={width} height={height} className="block">
          {baseline != null && (
            <line
              x1={0}
              x2={width}
              y1={plot.y(baseline)}
              y2={plot.y(baseline)}
              stroke={CHART.axis}
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}
          {area && (
            <path
              d={areaPath(values, plot.x, plot.y, height, build)}
              fill={color}
              opacity={0.08}
              stroke="none"
            />
          )}
          <motion.path
            d={build(values, plot.x, plot.y)}
            fill="none"
            stroke={color}
            className="neon-line"
            style={{ color }}
            strokeWidth={1.5}
            strokeLinejoin="miter"
            initial={reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ pathLength: { duration: 0.8, ease: EASE } }}
          />
          {interactive && <HoverCrosshair plot={plot} hover={hover} />}
          {interactive && hover.index != null && point && (
            <rect {...squareMarker(plot.x(hover.index), plot.y(point.value), 5)} fill={CHART.marker} />
          )}
          {interactive && <HoverCapture plot={plot} hover={hover} />}
        </svg>
      )}
      {interactive && hover.index != null && point && (
        <div
          className="tnum pointer-events-none absolute z-10 border border-border-strong bg-bg-panel-raised px-2 py-1 text-mono-sm text-text-primary"
          style={{
            left: Math.min(Math.max(plot.x(hover.index) + 8, 0), Math.max(width - 110, 0)),
            top: 0,
          }}
        >
          {point.label} · {format(point.value)}
        </div>
      )}
    </div>
  )
}

/**
 * Two opposing series in one frame (long vs short, bullish vs bearish) with no
 * axes — the row visual used across COT / DMX / Direction Overview.
 */
export function DualSparkline({
  up,
  down,
  className,
  format = (v) => v.toFixed(0),
}: {
  up: number[]
  down: number[]
  className?: string
  format?: (v: number) => string
}) {
  const [ref, { width, height }] = useMeasure<HTMLDivElement>()
  const reduce = useReducedMotion()
  const n = Math.min(up.length, down.length)
  const domain = linearDomain([...up, ...down], { pad: 0.1, tickCount: 2 })
  const plot = createPlot(width, height, n, domain, ZERO_PADDING)
  const hover = useHoverIndex(plot)
  const ready = plot.ready

  const upV = hover.index != null ? up[hover.index] : null
  const downV = hover.index != null ? down[hover.index] : null

  return (
    <div ref={ref} className={cn('relative h-9 w-full', className)}>
      {ready && (
        <svg width={width} height={height} className="block">
          {[
            { values: down.slice(0, n), color: CHART.down },
            { values: up.slice(0, n), color: CHART.up },
          ].map((s) => (
            <g key={s.color}>
              <path d={areaPath(s.values, plot.x, plot.y, height)} fill={s.color} opacity={0.1} stroke="none" />
              <motion.path
                d={linePath(s.values, plot.x, plot.y)}
                fill="none"
                stroke={s.color}
                className="neon-line"
                style={{ color: s.color }}
                strokeWidth={1.25}
                strokeLinejoin="miter"
                initial={reduce ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ pathLength: { duration: 0.7, ease: EASE } }}
              />
            </g>
          ))}
          <HoverCrosshair plot={plot} hover={hover} />
          {hover.index != null && upV != null && (
            <rect {...squareMarker(plot.x(hover.index), plot.y(upV), 5)} fill={CHART.up} />
          )}
          {hover.index != null && downV != null && (
            <rect {...squareMarker(plot.x(hover.index), plot.y(downV), 5)} fill={CHART.down} />
          )}
          <HoverCapture plot={plot} hover={hover} />
        </svg>
      )}
      {hover.index != null && upV != null && downV != null && (
        <div
          className="tnum pointer-events-none absolute z-10 border border-border-strong bg-bg-panel-raised px-2 py-1 text-mono-sm text-text-primary"
          style={{
            left: Math.min(Math.max(plot.x(hover.index) + 8, 0), Math.max(width - 110, 0)),
            top: 0,
          }}
        >
          {format(upV)} / {format(downV)}
        </div>
      )}
    </div>
  )
}
