import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { EASE } from '../utils'
import { CHART } from './palette'

export interface GaugeProps {
  /** Current value within [min, max]. */
  value: number
  min?: number
  max?: number
  label?: string
  /** Text under the needle, e.g. the formatted value. */
  caption?: string
  size?: number
  className?: string
}

const ARC_ID = 'gauge-arc'

/**
 * Semicircular gauge with a red→amber→green sweep and a straight needle.
 * Used for the Seasonality volatility reading.
 */
export default function Gauge({
  value,
  min = 0,
  max = 100,
  label,
  caption,
  size = 140,
  className,
}: GaugeProps) {
  const reduce = useReducedMotion()
  const w = size
  const h = size / 2 + 12
  const cx = w / 2
  const cy = size / 2
  const r = size / 2 - 10

  const pct = Math.max(0, Math.min(1, (value - min) / (max - min || 1)))
  const angle = Math.PI * (1 - pct)
  const nx = cx + Math.cos(angle) * (r - 6)
  const ny = cy - Math.sin(angle) * (r - 6)

  return (
    <div className={cn('flex flex-col items-center gap-2', className)}>
      {label && <span className="text-section-label uppercase text-text-secondary">{label}</span>}
      <svg width={w} height={h} className="block">
        <defs>
          <linearGradient id={ARC_ID} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={CHART.down} />
            <stop offset="50%" stopColor={CHART.warn} />
            <stop offset="100%" stopColor={CHART.up} />
          </linearGradient>
        </defs>
        <path
          d={`M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy}`}
          fill="none"
          stroke={`url(#${ARC_ID})`}
          strokeWidth={12}
        />
        <motion.line
          x1={cx}
          y1={cy}
          x2={nx}
          y2={ny}
          stroke={CHART.marker}
          strokeWidth={2}
          initial={reduce ? false : { x2: cx - (r - 6), y2: cy }}
          animate={{ x2: nx, y2: ny }}
          transition={{ duration: 0.7, ease: EASE }}
        />
        <rect x={cx - 3} y={cy - 3} width={6} height={6} fill={CHART.marker} />
      </svg>
      {caption && <span className="tnum text-value-md text-text-primary">{caption}</span>}
    </div>
  )
}
