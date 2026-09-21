import { motion, useReducedMotion } from 'framer-motion'
import { CHART } from './palette'
import { EASE } from '../utils'

export interface WinRateDonutProps {
  /** Share of winning periods, 0-100. */
  value: number
  wins: number
  total: number
  size?: number
  className?: string
}

/**
 * Wins-versus-losses ring.
 *
 * A single proportion against its complement, which a bar would state less
 * directly than a closed ring: the eye reads "most of the circle" without
 * consulting the axis.
 */
export default function WinRateDonut({
  value,
  wins,
  total,
  size = 148,
  className,
}: WinRateDonutProps) {
  const reduce = useReducedMotion()
  const stroke = Math.max(12, size * 0.13)
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const share = Math.min(100, Math.max(0, value)) / 100

  return (
    <div className={className} style={{ width: size, height: size, position: 'relative' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
        aria-label={`${wins} of ${total} periods positive`}>
        {/* Losses read as the remainder, so the full ring is always drawn. */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={CHART.down}
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={CHART.up}
          className="neon-line"
          style={{ color: CHART.up }}
          strokeWidth={stroke}
          strokeDasharray={c}
          // Rotated so the arc starts at twelve o'clock rather than three.
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - share) }}
          transition={{ duration: 0.7, ease: EASE }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
        <span className="text-section-label uppercase text-text-secondary">Win rate</span>
        <span className="tnum text-value-lg text-text-primary">{value.toFixed(0)}%</span>
        <span className="tnum text-label-sm text-text-muted">
          {wins}/{total}
        </span>
      </div>
    </div>
  )
}
