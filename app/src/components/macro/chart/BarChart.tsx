import { useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { EASE, useMeasure } from '../utils'
import ChartTooltip, { TooltipHeader, TooltipRow } from './ChartTooltip'
import { HoverCapture, HoverCrosshair, HoverXClip } from './ChartFrame'
import { CHART } from './palette'
import { AXIS_FONT, labelIndices } from './format'
import { createBarPlot, linearDomain } from './scale'
import { useHoverIndex } from './useHoverIndex'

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
  const reduce = useReducedMotion()

  const n = data.length
  const padB = showLabels ? 18 : 0
  const padT = showValues ? 16 : 4
  const domain = linearDomain(
    data.map((d) => d.value),
    { pad: 0.08, tickCount: 2, anchorZero: true },
  )
  const plot = createBarPlot(width, height, n, domain, {
    left: 0,
    right: 0,
    top: padT,
    bottom: padB,
  })
  const hover = useHoverIndex(plot)
  const uid = useId().replace(/:/g, '')
  const ready = plot.ready
  const slot = n > 0 ? plot.plotW / n : 0
  const barW = Math.max(slot - gap, 1)
  const shown = showLabels ? labelIndices(n, maxLabels) : []
  const zeroY = plot.y(0)
  const follow = hover.index != null
  const point = follow ? data[hover.index as number] : null
  const followHover = { ...hover, freeX: true }

  return (
    <div ref={ref} className={cn('relative min-h-0 w-full flex-1', className)}>
      {ready && (
        <svg width={width} height={height} className="block">
          {/* navy plot background — Bloomberg's charts sit on dark navy, not black */}
          <rect
            x={plot.padding.left}
            y={plot.padding.top}
            width={plot.plotW}
            height={plot.plotH}
            fill={CHART.plotBg}
          />
          <line x1={0} x2={width} y1={zeroY} y2={zeroY} stroke={CHART.grid} strokeWidth={1} />
          <defs>
            <HoverXClip id={`${uid}-hover-clip`} plot={plot} mouseX={hover.mouseX} active={follow} />
          </defs>
          <g clipPath={follow ? `url(#${uid}-hover-clip)` : undefined}>
            {data.map((d, i) => {
              const top = d.value >= 0 ? plot.y(d.value) : zeroY
              const barH = Math.max(Math.abs(zeroY - plot.y(d.value)), 1)
              const fill = signed ? (d.value >= 0 ? CHART.up : CHART.down) : color
              return (
                <g key={`${d.label}-${i}`}>
                  <motion.rect
                    x={i * slot + gap / 2}
                    width={barW}
                    fill={fill}
                    className="neon-fill"
                    style={{ color: fill }}
                    opacity={hover.index != null && hover.index !== i ? 0.45 : 1}
                    initial={reduce ? false : { y: zeroY, height: 0 }}
                    animate={{ y: top, height: barH }}
                    transition={{ duration: 0.5, delay: Math.min(i * 0.015, 0.3), ease: EASE }}
                  />
                  {showValues && (
                    <text
                      x={plot.x(i)}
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
          </g>
          {shown.map((i) => (
            <text
              key={`l-${i}`}
              x={plot.x(i)}
              y={height - 5}
              textAnchor="middle"
              fontSize={11}
              fill={CHART.axisText}
              style={AXIS_FONT}
            >
              {data[i].label}
            </text>
          ))}
          <HoverCrosshair plot={plot} hover={followHover} />
          <HoverCapture plot={plot} hover={hover} />
        </svg>
      )}
      {point && plot.ready && (
        <ChartTooltip anchorX={follow ? hover.mouseX : plot.x(hover.index as number)} containerWidth={width} top={plot.padding.top}>
          <TooltipHeader>{point.label}</TooltipHeader>
          <TooltipRow
            color={signed ? (point.value >= 0 ? CHART.up : CHART.down) : color}
            label="Value"
            value={format(point.value)}
            tone={signed ? (point.value >= 0 ? 'up' : 'down') : 'neutral'}
          />
        </ChartTooltip>
      )}
    </div>
  )
}
