import { useId, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { EASE } from '../utils'
import ChartFrame from './ChartFrame'
import ChartTooltip, { TooltipHeader, TooltipRow } from './ChartTooltip'
import { CHART } from './palette'
import { areaPath, linePath, squareMarker, stepPath } from './path'
import { createPlot, DEFAULT_PADDING, floatIndexAt, lerpAt, linearDomain, type Padding } from './scale'
import { useHoverIndex } from './useHoverIndex'
import { useMeasure } from '../utils'

export interface ChartSeries {
  key: string
  color: string
  values: number[]
  /** Fill the area between the line and the baseline. */
  area?: boolean
  /**
   * Fade that fill from Bloomberg's isolate blue down to the plot background,
   * instead of a flat wash of the line's own colour. The line and its marker
   * keep `color` unchanged — only the fill is recoloured.
   */
  gradient?: boolean
  dashed?: boolean
  opacity?: number
  width?: number
  /** Skip this series in the hover tooltip (faint yearly overlays). */
  silent?: boolean
}

export interface LineChartProps {
  /** Every series; the deselected ones are filtered out via `hiddenKeys`. */
  series: ChartSeries[]
  /** Keys excluded from drawing (and from the y domain). */
  hiddenKeys?: string[]
  /** Key to emphasise; every other series dims to 0.25. */
  focusKey?: string | null
  xLabels?: string[]
  maxXLabels?: number
  yFormat?: (v: number) => string
  /** Value formatter for tooltip rows. Defaults to `yFormat`. */
  valueFormat?: (v: number) => string
  /** Tooltip caption for a given index. Defaults to the x label. */
  tooltipTitle?: (index: number) => string
  variant?: 'line' | 'step'
  /** Keep 0 inside the y domain — required for percentage-change charts. */
  anchorZero?: boolean
  zeroLine?: boolean
  /** Square marker at the last point of each series. */
  endMarkers?: boolean
  /** Colour tooltip values by sign. */
  signedTooltip?: boolean
  tooltip?: boolean
  padding?: Partial<Padding>
  strokeWidth?: number
  tickCount?: number
  /**
   * Index range shaded behind the series, e.g. a seasonal entry-to-exit
   * window. Inclusive of both ends; ignored when start >= end.
   */
  band?: { start: number; end: number } | null
  /** Drag across the plot to pick an inclusive index window. */
  onBandChange?: (start: number, end: number) => void
  /**
   * Isolated-series scrub: hide the line past the cursor and park a marker
   * on the remaining tip. Multi-series charts leave this off.
   */
  clipToHover?: boolean
  className?: string
}

/**
 * Multi-series time-series chart: straight or stepped lines, optional area
 * fill, crosshair with an all-series tooltip, and a path-draw entrance.
 *
 * Backs Currency Strength, Asset Overview, COT/DMX evolution, Seasonality and
 * the prediction-market sparklines.
 */
export default function LineChart({
  series,
  hiddenKeys = [],
  focusKey = null,
  xLabels,
  maxXLabels = 8,
  yFormat = (v) => v.toFixed(2),
  valueFormat,
  tooltipTitle,
  variant = 'line',
  anchorZero = false,
  zeroLine = true,
  endMarkers = false,
  signedTooltip = false,
  tooltip = true,
  padding,
  strokeWidth = 1.5,
  tickCount = 4,
  band = null,
  onBandChange,
  clipToHover = false,
  className,
}: LineChartProps) {
  const [ref, { width, height }] = useMeasure<HTMLDivElement>()
  const reduce = useReducedMotion()

  const visible = useMemo(
    () => series.filter((s) => !hiddenKeys.includes(s.key)),
    [series, hiddenKeys],
  )

  // The longest series sets the scale. Keying it to the first one meant any
  // series with more points was mapped past the right edge of the frame; the
  // server aligns them onto one axis now, and this keeps a future mismatch
  // inside the plot instead of spilling over the y labels.
  const countSrc = visible.length > 0 ? visible : series
  const count = countSrc.reduce((m, s) => Math.max(m, s.values.length), 0)

  const domain = useMemo(() => {
    const src = visible.length > 0 ? visible : series
    return linearDomain(
      src.flatMap((s) => s.values),
      { anchorZero, tickCount },
    )
  }, [series, visible, anchorZero, tickCount])

  const pad: Padding = { ...DEFAULT_PADDING, ...padding }
  const plot = createPlot(width, height, count, domain, pad)
  const hover = useHoverIndex(plot)
  const dragFrom = useRef<number | null>(null)
  const [draftBand, setDraftBand] = useState<{ start: number; end: number } | null>(null)
  const shownBand = draftBand ?? band

  const onPointerDown = onBandChange
    ? (e: React.MouseEvent<SVGRectElement>) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const i = plot.indexAt(e.clientX - rect.left)
        dragFrom.current = i
        setDraftBand({ start: i, end: i })
      }
    : undefined

  const onPointerMove = (e: React.MouseEvent<SVGRectElement>) => {
    hover.onMouseMove(e)
    if (dragFrom.current == null) return
    const rect = e.currentTarget.getBoundingClientRect()
    const i = plot.indexAt(e.clientX - rect.left)
    const start = Math.min(dragFrom.current, i)
    const end = Math.max(dragFrom.current, i)
    setDraftBand({ start, end })
  }

  const onPointerUp = () => {
    if (dragFrom.current == null || !draftBand || !onBandChange) return
    if (draftBand.end - draftBand.start >= 2) onBandChange(draftBand.start, draftBand.end)
    dragFrom.current = null
    setDraftBand(null)
  }

  const onPointerLeave = () => {
    hover.onMouseLeave()
    if (dragFrom.current == null) return
    dragFrom.current = null
    setDraftBand(null)
  }
  const build = variant === 'step' ? stepPath : linePath
  // Gradient ids must be unique per chart: four of these render on one page.
  const uid = useId().replace(/:/g, '')
  const fmtValue = valueFormat ?? yFormat

  const rows = useMemo(() => {
    if (hover.index == null) return []
    const t = clipToHover
      ? floatIndexAt(hover.mouseX - pad.left, plot.plotW, count)
      : hover.index
    // Selected series only: listing all 28 pairs turned the tooltip into a
    // full-height column of mostly +0.00% rows that hid the three being read.
    return visible
      .filter((s) => !s.silent)
      .map((s) => ({
        key: s.key,
        color: s.color,
        value: clipToHover ? lerpAt(s.values, t) : (s.values[hover.index as number] ?? 0),
      }))
      .sort((a, b) => b.value - a.value)
  }, [visible, hover.index, hover.mouseX, clipToHover, pad.left, plot.plotW, count])

  const caption =
    hover.index == null
      ? ''
      : (tooltipTitle?.(hover.index) ?? xLabels?.[hover.index] ?? String(hover.index))

  return (
    <div ref={ref} className={cn('relative min-h-0 min-w-0 flex-1 self-stretch', className)}>
      {plot.ready && (
        <ChartFrame
          plot={plot}
          domain={domain}
          xLabels={xLabels}
          maxXLabels={maxXLabels}
          yFormat={yFormat}
          zeroLine={zeroLine}
          hover={
            tooltip || onBandChange || clipToHover
              ? {
                  ...hover,
                  freeX: clipToHover,
                  onMouseMove: onPointerMove,
                  onMouseLeave: onPointerLeave,
                  onMouseDown: onPointerDown,
                  onMouseUp: onPointerUp,
                }
              : undefined
          }
        >
          {/* Behind the series, so the shaded window reads as background
              rather than as another plotted value. */}
          {shownBand && shownBand.end > shownBand.start && (
            <rect
              x={plot.x(shownBand.start)}
              y={pad.top}
              width={plot.x(shownBand.end) - plot.x(shownBand.start)}
              height={plot.plotH}
              fill={CHART.marker}
              fillOpacity={0.09}
            />
          )}
          <defs>
            {visible.map((s, i) =>
              s.area && s.gradient ? (
                <linearGradient key={s.key} id={`${uid}-fill-${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART.isolate} stopOpacity={0.55} />
                  <stop offset="100%" stopColor={CHART.isolate} stopOpacity={0} />
                </linearGradient>
              ) : null,
            )}
            {clipToHover && hover.index != null && (
              <clipPath id={`${uid}-hover-clip`}>
                <rect
                  x={pad.left}
                  y={pad.top}
                  width={Math.max(0, hover.mouseX - pad.left)}
                  height={plot.plotH}
                />
              </clipPath>
            )}
          </defs>
          <g
            clipPath={
              clipToHover && hover.index != null ? `url(#${uid}-hover-clip)` : undefined
            }
          >
            {visible.map((s, rank) => {
              const dimmed = focusKey != null && focusKey !== s.key
              const d = build(s.values, plot.x, plot.y)
              const last = s.values[s.values.length - 1]
              return (
                <g key={s.key}>
                  {s.area && (
                    <motion.path
                      d={areaPath(s.values, plot.x, plot.y, pad.top + plot.plotH, build)}
                      fill={s.gradient ? `url(#${uid}-fill-${rank})` : s.color}
                      stroke="none"
                      initial={reduce ? false : { opacity: 0 }}
                      // A gradient already carries its own alpha ramp, so it is
                      // drawn at full opacity; a flat wash needs damping.
                      animate={{
                        opacity: s.gradient
                          ? dimmed
                            ? 0.3
                            : (s.opacity ?? 1)
                          : dimmed
                            ? 0.04
                            : (s.opacity ?? 0.12) * (s.area && !s.gradient ? 1 : 1),
                      }}
                      transition={{
                        duration: 0.4,
                        delay: rank * 0.06,
                        ease: EASE,
                      }}
                    />
                  )}
                  <motion.path
                    d={d}
                    fill="none"
                    stroke={s.color}
                    className="neon-line"
                    style={{ color: s.color }}
                    strokeWidth={s.width ?? strokeWidth}
                    strokeLinejoin="miter"
                    strokeLinecap="butt"
                    strokeDasharray={s.dashed ? '4 4' : undefined}
                    initial={reduce ? false : { pathLength: 0, opacity: 1 }}
                    animate={{ pathLength: 1, opacity: dimmed ? 0.25 : (s.opacity ?? 1) }}
                    transition={{
                      pathLength: {
                        duration: 0.8,
                        delay: rank * 0.06,
                        ease: EASE,
                      },
                      opacity: { duration: 0.15 },
                    }}
                  />
                  {endMarkers && last != null && !(clipToHover && hover.index != null) && (
                    <rect
                      {...squareMarker(plot.x(s.values.length - 1), plot.y(last))}
                      fill={s.color}
                      opacity={dimmed ? 0.25 : 1}
                    />
                  )}
                </g>
              )
            })}
          </g>
          {clipToHover &&
            hover.index != null &&
            visible.map((s) => {
              const t = floatIndexAt(hover.mouseX - pad.left, plot.plotW, count)
              const v = lerpAt(s.values, t)
              return (
                <rect
                  key={`${s.key}-cursor`}
                  {...squareMarker(hover.mouseX, plot.y(v))}
                  fill={s.color}
                />
              )
            })}
        </ChartFrame>
      )}

      {tooltip && hover.index != null && plot.ready && (
        <ChartTooltip
          anchorX={clipToHover ? hover.mouseX : plot.x(hover.index)}
          containerWidth={width}
          top={pad.top}
        >
          <TooltipHeader>{caption}</TooltipHeader>
          {rows.map((r) => (
            <TooltipRow
              key={r.key}
              color={r.color}
              label={r.key}
              value={fmtValue(r.value)}
              tone={signedTooltip ? (r.value >= 0 ? 'up' : 'down') : 'neutral'}
            />
          ))}
        </ChartTooltip>
      )}
    </div>
  )
}

/** Neutral single-series colour for charts that do not carry a semantic palette. */
export const NEUTRAL_SERIES = CHART.neutral
