import { useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { EASE, useMeasure } from '../utils'
import { HoverCapture, HoverCrosshair, HoverXClip } from './ChartFrame'
import { CHART } from './palette'
import { areaPath, linePath, squareMarker, stepPath } from './path'
import { createPlot, floatIndexAt, lerpAt, linearDomain, ZERO_PADDING } from './scale'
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
  const uid = useId().replace(/:/g, '')

  const n = data.length
  const values = data.map((d) => d.value)
  const domain = linearDomain(values, { pad: 0.08, tickCount: 2 })
  const plot = createPlot(width, height, n, domain, ZERO_PADDING)
  const hover = useHoverIndex(plot)
  const ready = plot.ready
  const build = variant === 'step' ? stepPath : linePath
  const follow = interactive && hover.index != null
  const t = follow ? floatIndexAt(hover.mouseX, plot.plotW, n) : 0
  const tip = follow ? lerpAt(values, t) : 0
  const point = hover.index != null ? data[hover.index] : null
  const followHover = { ...hover, freeX: true }

  return (
    <div ref={ref} className={cn('relative h-16 w-full', className)}>
      {ready && (
        <svg width={width} height={height} className="block">
          <defs>
            <HoverXClip id={`${uid}-hover-clip`} plot={plot} mouseX={hover.mouseX} active={follow} />
          </defs>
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
          <g clipPath={follow ? `url(#${uid}-hover-clip)` : undefined}>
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
          </g>
          {follow && <rect {...squareMarker(hover.mouseX, plot.y(tip), 5)} fill={color} />}
          {interactive && <HoverCrosshair plot={plot} hover={followHover} />}
          {interactive && <HoverCapture plot={plot} hover={hover} />}
        </svg>
      )}
      {follow && point && (
        <div
          className="tnum pointer-events-none absolute z-10 border border-border-strong bg-bg-panel-raised px-2 py-1 text-mono-sm text-text-primary"
          style={{
            left: Math.min(Math.max(hover.mouseX + 8, 0), Math.max(width - 110, 0)),
            top: 0,
          }}
        >
          {point.label} · {format(tip)}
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
  const uid = useId().replace(/:/g, '')
  const n = Math.min(up.length, down.length)
  const domain = linearDomain([...up, ...down], { pad: 0.1, tickCount: 2 })
  const plot = createPlot(width, height, n, domain, ZERO_PADDING)
  const hover = useHoverIndex(plot)
  const ready = plot.ready
  const follow = hover.index != null
  const t = follow ? floatIndexAt(hover.mouseX, plot.plotW, n) : 0
  const upV = follow ? lerpAt(up, t) : 0
  const downV = follow ? lerpAt(down, t) : 0
  const followHover = { ...hover, freeX: true }

  return (
    <div ref={ref} className={cn('relative h-9 w-full', className)}>
      {ready && (
        <svg width={width} height={height} className="block">
          <defs>
            <HoverXClip id={`${uid}-hover-clip`} plot={plot} mouseX={hover.mouseX} active={follow} />
          </defs>
          <g clipPath={follow ? `url(#${uid}-hover-clip)` : undefined}>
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
          </g>
          {follow && <rect {...squareMarker(hover.mouseX, plot.y(upV), 5)} fill={CHART.up} />}
          {follow && <rect {...squareMarker(hover.mouseX, plot.y(downV), 5)} fill={CHART.down} />}
          <HoverCrosshair plot={plot} hover={followHover} />
          <HoverCapture plot={plot} hover={hover} />
        </svg>
      )}
      {follow && (
        <div
          className="tnum pointer-events-none absolute z-10 border border-border-strong bg-bg-panel-raised px-2 py-1 text-mono-sm text-text-primary"
          style={{
            left: Math.min(Math.max(hover.mouseX + 8, 0), Math.max(width - 110, 0)),
            top: 0,
          }}
        >
          {format(upV)} / {format(downV)}
        </div>
      )}
    </div>
  )
}
