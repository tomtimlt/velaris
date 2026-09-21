import { useState } from 'react'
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
 * Angle share in [0, 1) from twelve o'clock, clockwise — same origin as the
 * win arc. Pure so hover tests do not need to render the ring.
 */
export function donutShareFromCenter(dx: number, dy: number): number {
  let ang = Math.atan2(dx, -dy)
  if (ang < 0) ang += Math.PI * 2
  return ang / (Math.PI * 2)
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
  const cx = size / 2
  const cy = size / 2
  const [hoverShare, setHoverShare] = useState<number | null>(null)
  const hoverWin = hoverShare != null && hoverShare < share

  const tick =
    hoverShare == null
      ? null
      : (() => {
          const ang = hoverShare * Math.PI * 2
          const inner = r - stroke / 2
          const outer = r + stroke / 2
          const sin = Math.sin(ang)
          const cos = Math.cos(ang)
          return {
            x1: cx + inner * sin,
            y1: cy - inner * cos,
            x2: cx + outer * sin,
            y2: cy - outer * cos,
          }
        })()

  return (
    <div className={className} style={{ width: size, height: size, position: 'relative' }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${wins} of ${total} periods positive`}
        onMouseLeave={() => setHoverShare(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const dx = e.clientX - rect.left - rect.width / 2
          const dy = e.clientY - rect.top - rect.height / 2
          setHoverShare(donutShareFromCenter(dx, dy))
        }}
      >
        {/* Losses read as the remainder, so the full ring is always drawn. */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={CHART.down}
          strokeWidth={stroke}
          opacity={hoverShare != null && hoverWin ? 0.4 : 1}
        />
        <motion.circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke={CHART.up}
          className="neon-line"
          style={{ color: CHART.up }}
          strokeWidth={stroke}
          strokeDasharray={c}
          // Rotated so the arc starts at twelve o'clock rather than three.
          transform={`rotate(-90 ${cx} ${cy})`}
          opacity={hoverShare != null && !hoverWin ? 0.4 : 1}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - share) }}
          transition={{ duration: 0.7, ease: EASE }}
        />
        {tick && (
          <line
            data-chart-hover="crosshair"
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={CHART.axis}
            strokeWidth={2}
            pointerEvents="none"
          />
        )}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5">
        <span className="text-section-label uppercase text-text-secondary">
          {hoverShare == null ? 'Win rate' : hoverWin ? 'Wins' : 'Losses'}
        </span>
        <span className="tnum text-value-lg text-text-primary">
          {hoverShare == null
            ? `${value.toFixed(0)}%`
            : hoverWin
              ? `${wins}`
              : `${Math.max(0, total - wins)}`}
        </span>
        <span className="tnum text-label-sm text-text-muted">
          {wins}/{total}
        </span>
      </div>
    </div>
  )
}
