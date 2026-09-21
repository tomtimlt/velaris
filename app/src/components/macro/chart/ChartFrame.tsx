import type { ReactNode } from 'react'
import { CHART } from './palette'
import { AXIS_FONT, axisLabelIndices } from './format'
import type { Domain, Plot } from './scale'
import type { HoverState } from './useHoverIndex'

export interface ChartFrameProps {
  plot: Plot
  domain: Domain
  /** One label per data index; only a readable subset is drawn. */
  xLabels?: string[]
  maxXLabels?: number
  yFormat?: (v: number) => string
  /** Dashed line at y=0 when the domain straddles zero. */
  zeroLine?: boolean
  hover?: HoverState
  /** Marks (lines, bars, areas) drawn inside the plot area. */
  children?: ReactNode
  /** Extra layer drawn above the crosshair but below the mouse overlay. */
  overlay?: ReactNode
  /** Bubble chips on the axes at the crosshair position (Highcharts-style). */
  hoverLabels?: boolean
}

/** Vertical (snapped or free) + horizontal (cursor) hair — the suivi primitive. */
export function HoverCrosshair({
  plot,
  hover,
}: {
  plot: Pick<Plot, 'padding' | 'plotW' | 'plotH' | 'x'>
  hover: HoverState
}) {
  if (hover.index == null) return null
  const vx = hover.freeX ? hover.mouseX : plot.x(hover.index)
  return (
    <g pointerEvents="none" data-chart-hover="crosshair">
      <line
        x1={vx}
        x2={vx}
        y1={plot.padding.top}
        y2={plot.padding.top + plot.plotH}
        stroke={CHART.axis}
        strokeWidth={1}
      />
      <line
        x1={plot.padding.left}
        x2={plot.padding.left + plot.plotW}
        y1={hover.mouseY}
        y2={hover.mouseY}
        stroke={CHART.axis}
        strokeWidth={1}
      />
    </g>
  )
}

/**
 * Assets-board abscissa scrub: hide marks to the right of the pointer.
 * Same clip LineChart uses so the series follows the mouse on X.
 */
export function HoverXClip({
  id,
  plot,
  mouseX,
  active,
}: {
  id: string
  plot: Pick<Plot, 'padding' | 'plotH'>
  mouseX: number
  active: boolean
}) {
  if (!active) return null
  return (
    <clipPath id={id} data-chart-x-follow="clip">
      <rect
        x={plot.padding.left}
        y={plot.padding.top}
        width={Math.max(0, mouseX - plot.padding.left)}
        height={plot.plotH}
      />
    </clipPath>
  )
}

/** Transparent plot-area rect that drives `useHoverIndex`. */
export function HoverCapture({
  plot,
  hover,
}: {
  plot: Pick<Plot, 'padding' | 'plotW' | 'plotH'>
  hover: HoverState
}) {
  return (
    <rect
      data-chart-hover="capture"
      x={plot.padding.left}
      y={plot.padding.top}
      width={plot.plotW}
      height={plot.plotH}
      fill="transparent"
      onMouseMove={hover.onMouseMove}
      onMouseLeave={hover.onMouseLeave}
      onMouseDown={hover.onMouseDown}
      onMouseUp={hover.onMouseUp}
      style={hover.onMouseDown ? { cursor: 'ew-resize' } : undefined}
    />
  )
}

/**
 * Everything in a chart that is not a data mark: grid, axes, zero line,
 * crosshair and the transparent mouse-capture rect.
 *
 * Draw order matches the original hand-rolled charts — grid, zero line,
 * x labels, marks, crosshair, overlay, capture rect.
 */
export default function ChartFrame({
  plot,
  domain,
  xLabels,
  maxXLabels = 8,
  yFormat = (v) => v.toFixed(2),
  zeroLine = true,
  hover,
  children,
  overlay,
  hoverLabels = false,
}: ChartFrameProps) {
  const { padding, width, height, plotW, plotH, x, y } = plot
  const n = xLabels?.length ?? 0
  const shown = xLabels ? axisLabelIndices(xLabels, maxXLabels) : []
  const hoverIndex = hover?.index ?? null
  const hoverY = hover?.mouseY ?? 0

  return (
    <svg width={width} height={height} className="block">
      {/* plot background */}
      <rect x={padding.left} y={padding.top} width={plotW} height={plotH} fill={CHART.plotBg} />

      {/* horizontal grid + right-side y labels */}
      {domain.ticks.map((t) => (
        <g key={t}>
          <line
            x1={padding.left}
            x2={padding.left + plotW}
            y1={y(t)}
            y2={y(t)}
            stroke={CHART.grid}
            strokeWidth={1}
          />
          <text
            x={width - 6}
            y={y(t) + 3.5}
            textAnchor="end"
            fontSize={11}
            fill={CHART.axisText}
            style={AXIS_FONT}
          >
            {yFormat(t)}
          </text>
        </g>
      ))}

      {/* dashed zero line */}
      {zeroLine && domain.min < 0 && domain.max > 0 && (
        <line
          x1={padding.left}
          x2={padding.left + plotW}
          y1={y(0)}
          y2={y(0)}
          stroke={CHART.axis}
          strokeWidth={1}
          strokeDasharray="4 4"
        />
      )}

      {/* x axis labels — edge labels anchored inward so they never clip */}
      {xLabels &&
        shown.map((i) => (
          <text
            key={`${xLabels[i]}-${i}`}
            x={i === 0 ? padding.left : i === n - 1 ? padding.left + plotW : x(i)}
            y={height - 6}
            textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
            fontSize={11}
            fill={CHART.axisText}
            style={AXIS_FONT}
          >
            {xLabels[i]}
          </text>
        ))}

      {children}

      {hover && <HoverCrosshair plot={plot} hover={hover} />}

      {/* axis chips at the crosshair position — inverted cursor value + bar time */}
      {hoverIndex != null && hoverLabels && (
        <g pointerEvents="none">
          {(() => {
            const v = domain.max - ((hoverY - padding.top) / Math.max(plotH, 1)) * (domain.max - domain.min)
            const text = yFormat(v)
            const bw = Math.max(text.length * 6.8 + 12, 42)
            const cy = Math.min(Math.max(hoverY, padding.top + 8), padding.top + plotH - 8)
            const bx = Math.max(width - bw - 3, 0)
            return (
              <>
                <rect x={bx} y={cy - 8} width={bw} height={16} rx={2} fill={CHART.axis} />
                <text
                  x={bx + bw / 2}
                  y={cy + 3.5}
                  textAnchor="middle"
                  fontSize={11}
                  fill={CHART.marker}
                  style={AXIS_FONT}
                >
                  {text}
                </text>
              </>
            )
          })()}
          {xLabels && xLabels[hoverIndex] != null &&
            (() => {
              const t = xLabels[hoverIndex]
              const bw = Math.max(t.length * 6.4 + 12, 46)
              const cx = Math.min(
                Math.max(x(hoverIndex), padding.left + bw / 2),
                padding.left + Math.max(plotW, bw) - bw / 2,
              )
              return (
                <>
                  <rect x={cx - bw / 2} y={height - 19} width={bw} height={16} rx={2} fill={CHART.axis} />
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize={11}
                    fill={CHART.marker}
                    style={AXIS_FONT}
                  >
                    {t}
                  </text>
                </>
              )
            })()}
        </g>
      )}

      {overlay}

      {hover && <HoverCapture plot={plot} hover={hover} />}
    </svg>
  )
}
