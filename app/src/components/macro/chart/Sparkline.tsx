import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { EASE, useMeasure } from '../utils'
import { CHART } from './palette'
import { areaPath, linePath, stepPath } from './path'
import { linearDomain } from './scale'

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
  const [hover, setHover] = useState<number | null>(null)
  const reduce = useReducedMotion()

  const n = data.length
  const ready = width > 0 && height > 0 && n > 1
  const values = data.map((d) => d.value)
  const domain = linearDomain(values, { pad: 0.08, tickCount: 2 })

  const x = (i: number) => (i / (n - 1)) * width
  const y = (v: number) =>
    height - ((v - domain.min) / (domain.max - domain.min || 1)) * height

  const build = variant === 'step' ? stepPath : linePath
  const point = hover != null ? data[hover] : null

  return (
    <div ref={ref} className={cn('relative h-16 w-full', className)}>
      {ready && (
        <svg
          width={width}
          height={height}
          className="block"
          onMouseLeave={() => interactive && setHover(null)}
          onMouseMove={(e) => {
            if (!interactive) return
            const rect = e.currentTarget.getBoundingClientRect()
            const idx = Math.round(((e.clientX - rect.left) / width) * (n - 1))
            setHover(Math.min(n - 1, Math.max(0, idx)))
          }}
        >
          {baseline != null && (
            <line
              x1={0}
              x2={width}
              y1={y(baseline)}
              y2={y(baseline)}
              stroke={CHART.axis}
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}
          {area && (
            <path
              d={areaPath(values, x, y, height, build)}
              fill={color}
              opacity={0.08}
              stroke="none"
            />
          )}
          <motion.path
            d={build(values, x, y)}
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
          {hover != null && (
            <line x1={x(hover)} x2={x(hover)} y1={0} y2={height} stroke={CHART.axis} strokeWidth={1} />
          )}
          {hover != null && point && (
            <rect
              x={x(hover) - 2.5}
              y={y(point.value) - 2.5}
              width={5}
              height={5}
              fill={CHART.marker}
            />
          )}
        </svg>
      )}
      {hover != null && point && (
        <div
          className="tnum pointer-events-none absolute z-10 border border-border-strong bg-bg-panel-raised px-2 py-1 text-mono-sm text-text-primary"
          style={{
            left: Math.min(Math.max(x(hover) + 8, 0), Math.max(width - 110, 0)),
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
}: {
  up: number[]
  down: number[]
  className?: string
}) {
  const [ref, { width, height }] = useMeasure<HTMLDivElement>()
  const reduce = useReducedMotion()
  const n = Math.min(up.length, down.length)
  const ready = width > 0 && height > 0 && n > 1
  const domain = linearDomain([...up, ...down], { pad: 0.1, tickCount: 2 })

  const x = (i: number) => (i / (n - 1)) * width
  const y = (v: number) => height - ((v - domain.min) / (domain.max - domain.min || 1)) * height

  return (
    <div ref={ref} className={cn('relative h-9 w-full', className)}>
      {ready && (
        <svg width={width} height={height} className="block">
          {[
            { values: down.slice(0, n), color: CHART.down },
            { values: up.slice(0, n), color: CHART.up },
          ].map((s) => (
            <g key={s.color}>
              <path d={areaPath(s.values, x, y, height)} fill={s.color} opacity={0.1} stroke="none" />
              <motion.path
                d={linePath(s.values, x, y)}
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
        </svg>
      )}
    </div>
  )
}
