import { useMemo } from 'react'
import ChartFrame from './ChartFrame'
import ChartTooltip, { TooltipHeader, TooltipRow } from './ChartTooltip'
import { CHART } from './palette'
import { bandArea, linePath, linePathGapped } from './path'
import { createPlot, DEFAULT_PADDING, linearDomain, type Padding } from './scale'
import { useHoverIndex } from './useHoverIndex'
import { candleGeometry, plotWithBand, type Band } from './candle'
import { compactNumber, AXIS_FONT } from './format'

export type OverlayMark = {
  key: string
  color: string
  kind: 'line' | 'band' | 'cloud'
  values: (number | null)[]
  valuesB?: (number | null)[]
}

export interface CandleChartProps {
  opens: number[]
  highs: number[]
  lows: number[]
  closes: number[]
  volumes: number[]
  dates: string[]
  /** False → close line, never synthetic candle bodies. */
  candles: boolean
  /** Up bodies drawn as outlines only (classic hollow candles). */
  hollow?: boolean
  /** Close line with an area fill beneath it. */
  area?: boolean
  volume: boolean
  overlays?: OverlayMark[]
  band: Band
  width: number
  height: number
  xLabels?: string[]
  hoverIndex: number | null
  onHoverIndex: (index: number | null) => void
  yFormat?: (v: number) => string
  priceDigits?: number
}

function OverlayLayer({
  overlays,
  x,
  y,
}: {
  overlays: OverlayMark[]
  x: (i: number) => number
  y: (v: number) => number
}) {
  return (
    <g>
      {overlays.map((m) => {
        if ((m.kind === 'band' || m.kind === 'cloud') && m.valuesB) {
          return (
            <g key={m.key}>
              <path
                d={bandArea(m.values, m.valuesB, x, y)}
                fill={m.color}
                fillOpacity={m.kind === 'cloud' ? 0.16 : 0.1}
                stroke="none"
              />
              <path d={linePathGapped(m.values, x, y)} fill="none" stroke={m.color} strokeWidth={1} />
              <path d={linePathGapped(m.valuesB, x, y)} fill="none" stroke={m.color} strokeWidth={1} />
            </g>
          )
        }
        return (
          <path
            key={m.key}
            d={linePathGapped(m.values, x, y)}
            fill="none"
            stroke={m.color}
            strokeWidth={1.25}
          />
        )
      })}
    </g>
  )
}

/**
 * Price pane with optional volume strip. `band` is created by the parent so
 * this pane and any oscillator beneath it share the same slot geometry.
 */
export default function CandleChart({
  opens,
  highs,
  lows,
  closes,
  volumes,
  dates,
  candles,
  hollow = false,
  area = false,
  volume,
  overlays = [],
  band,
  width,
  height,
  xLabels,
  hoverIndex,
  onHoverIndex,
  yFormat,
  priceDigits = 2,
}: CandleChartProps) {
  const n = closes.length
  const showVol = volume && volumes.some((v) => v > 0)
  const volH = showVol ? Math.max(Math.round(height * 0.18), 56) : 0
  const priceH = Math.max(height - volH, 0)
  const pad: Padding = { ...DEFAULT_PADDING, bottom: showVol ? 4 : DEFAULT_PADDING.bottom }
  const volPad: Padding = { ...DEFAULT_PADDING, top: 4 }

  const overlayVals = useMemo(
    () => overlays.flatMap((m) => [...m.values, ...(m.valuesB ?? [])]).filter((v): v is number => v != null),
    [overlays],
  )

  const priceDomain = useMemo(
    () => linearDomain(candles ? [...highs, ...lows, ...overlayVals] : [...closes, ...overlayVals], { pad: 0.08 }),
    [candles, highs, lows, closes, overlayVals],
  )

  const volDomain = useMemo(() => linearDomain(volumes, { pad: 0.08, tickCount: 2, anchorZero: true }), [volumes])

  const priceBase = createPlot(width, priceH, n, priceDomain, pad)
  const pricePlot = plotWithBand(priceBase, band)
  const volBase = createPlot(width, volH, n, volDomain, volPad)
  const volPlot = plotWithBand(volBase, band)

  const priceHover = useHoverIndex(pricePlot, { index: hoverIndex, onIndex: onHoverIndex })
  const volHover = useHoverIndex(volPlot, { index: hoverIndex, onIndex: onHoverIndex })

  const fmt = yFormat ?? ((v: number) => v.toFixed(priceDigits))
  const hi = hoverIndex
  const hoverOpen = hi != null ? opens[hi] : null
  const hoverHigh = hi != null ? highs[hi] : null
  const hoverLow = hi != null ? lows[hi] : null
  const hoverClose = hi != null ? closes[hi] : null
  const hoverVol = hi != null ? volumes[hi] : null
  const hoverDate = hi != null ? dates[hi] : null

  if (n < 2 || width < 8 || priceH < 8 || !pricePlot.ready) return null

  const lastClose = closes[n - 1]
  const lastOpen = opens[n - 1] ?? lastClose
  const lastY = lastClose != null ? pricePlot.y(lastClose) : 0
  const lastVisible =
    lastClose != null && lastY >= pad.top && lastY <= pad.top + pricePlot.plotH
  const lastColor = lastClose != null && lastClose >= lastOpen ? CHART.up : CHART.down
  const lineBottom = pad.top + pricePlot.plotH

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col">
      <div className="min-h-0" style={{ height: priceH }}>
        <ChartFrame
          plot={pricePlot}
          domain={priceDomain}
          xLabels={showVol ? undefined : xLabels}
          yFormat={fmt}
          zeroLine={false}
          hover={priceHover}
          hoverLabels
        >
          {candles
            ? closes.map((_, i) => {
                const g = candleGeometry(opens[i], highs[i], lows[i], closes[i], i, band, pricePlot.y)
                const color = g.up ? CHART.up : CHART.down
                const fill = g.up && hollow ? CHART.plotBg : color
                return (
                  <g key={i}>
                    <line
                      x1={g.wick.x1}
                      x2={g.wick.x2}
                      y1={g.wick.y1}
                      y2={g.wick.y2}
                      stroke={color}
                      strokeWidth={1}
                    />
                    <rect
                      x={g.x}
                      y={g.y}
                      width={g.width}
                      height={g.bodyH}
                      fill={fill}
                      stroke={fill === color ? undefined : color}
                      strokeWidth={1}
                    />
                  </g>
                )
              })
            : (
              <>
                {area && (
                  <path
                    d={`${linePath(closes, pricePlot.x, pricePlot.y)} L ${pricePlot.x(n - 1)},${lineBottom} L ${pricePlot.x(0)},${lineBottom} Z`}
                    fill={CHART.accent}
                    fillOpacity={0.14}
                    stroke="none"
                  />
                )}
                <path
                  d={linePath(closes, pricePlot.x, pricePlot.y)}
                  fill="none"
                  stroke={area ? CHART.accent : CHART.neutral}
                  strokeWidth={1.5}
                />
              </>
            )}
          <OverlayLayer overlays={overlays} x={pricePlot.x} y={pricePlot.y} />
          {lastVisible && lastClose != null && (
            <g pointerEvents="none">
              <line
                x1={pad.left}
                x2={pad.left + pricePlot.plotW}
                y1={lastY}
                y2={lastY}
                stroke={lastColor}
                strokeWidth={1}
                strokeDasharray="4 3"
                opacity={0.85}
              />
              {(() => {
                const text = fmt(lastClose)
                const bw = Math.max(text.length * 6.8 + 12, 42)
                const bx = Math.max(width - bw - 3, 0)
                return (
                  <>
                    <rect x={bx} y={lastY - 8} width={bw} height={16} rx={2} fill={lastColor} />
                    <text
                      x={bx + bw / 2}
                      y={lastY + 3.5}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={600}
                      fill="#FFFFFF"
                      style={AXIS_FONT}
                    >
                      {text}
                    </text>
                  </>
                )
              })()}
            </g>
          )}
        </ChartFrame>
      </div>

      {showVol && volH > 0 && volPlot.ready && (
        <div className="shrink-0 border-t border-border" style={{ height: volH }}>
          <ChartFrame
            plot={volPlot}
            domain={volDomain}
            xLabels={xLabels}
            yFormat={(v) => compactNumber(v)}
            zeroLine={false}
            hover={volHover}
            hoverLabels
          >
            {volumes.map((v, i) => {
              const up = closes[i] >= opens[i]
              const top = volPlot.y(v)
              const bot = volPlot.y(0)
              const h = Math.max(bot - top, 1)
              return (
                <rect
                  key={i}
                  x={band.center(i) - band.bodyW / 2}
                  y={top}
                  width={band.bodyW}
                  height={h}
                  fill={up ? CHART.up : CHART.down}
                  opacity={0.7}
                />
              )
            })}
          </ChartFrame>
        </div>
      )}

      {hi != null && hoverClose != null && (
        <ChartTooltip anchorX={pricePlot.x(hi)} containerWidth={width} top={pad.top}>
          <TooltipHeader>{hoverDate ?? ''}</TooltipHeader>
          {candles ? (
            <>
              <TooltipRow label="O" value={fmt(hoverOpen ?? hoverClose)} />
              <TooltipRow label="H" value={fmt(hoverHigh ?? hoverClose)} tone="up" />
              <TooltipRow label="L" value={fmt(hoverLow ?? hoverClose)} tone="down" />
              <TooltipRow label="C" value={fmt(hoverClose)} />
              {hoverOpen != null && (
                <TooltipRow
                  label="Δ"
                  value={(() => {
                    const d = hoverClose - hoverOpen
                    const pct = hoverOpen !== 0 ? (d / hoverOpen) * 100 : 0
                    return `${d >= 0 ? '+' : '-'}${fmt(Math.abs(d))} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`
                  })()}
                  tone={hoverClose >= hoverOpen ? 'up' : 'down'}
                />
              )}
            </>
          ) : (
            <TooltipRow label="C" value={fmt(hoverClose)} />
          )}
          {showVol && hoverVol != null && <TooltipRow label="V" value={compactNumber(hoverVol)} />}
        </ChartTooltip>
      )}
    </div>
  )
}
