import { useId } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatSigned } from '@/components/macro/utils'
import { useMeasure } from '@/components/macro/utils'
import ChartTooltip, { TooltipHeader, TooltipRow } from '@/components/macro/chart/ChartTooltip'
import { HoverCapture, HoverCrosshair, HoverXClip } from '@/components/macro/chart/ChartFrame'
import { AXIS_FONT } from '@/components/macro/chart/format'
import { squareMarker } from '@/components/macro/chart/path'
import { createPlot, floatIndexAt, lerpAt } from '@/components/macro/chart/scale'
import { useHoverIndex } from '@/components/macro/chart/useHoverIndex'
import {
  CLASS_LABEL,
  extremeStyle,
  flowStyle,
  formatInt,
  mmYy,
  reversalStyle,
  type CotTableRow,
} from './shared'

interface CotDrawerProps {
  row: CotTableRow
  reportDate: string
  onClose?: () => void
  embedded?: boolean
}

const NL = '#3D6B9A'
const PCT = '#7EB6D9'

function linePath(
  values: (number | null)[],
  x: (i: number) => number,
  y: (v: number) => number,
): string {
  let d = ''
  let pen = false
  for (let i = 0; i < values.length; i++) {
    const v = values[i]
    if (v == null) {
      pen = false
      continue
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)} `
    pen = true
  }
  return d.trim()
}

function InstrumentChart({ row, tall }: { row: CotTableRow; tall?: boolean }) {
  const [ref, { width, height }] = useMeasure<HTMLDivElement>()
  const uid = useId().replace(/:/g, '')
  const hist = row.history
  const n = hist.length
  const pad = { top: 10, right: 8, bottom: 20, left: 28 }
  const plot = createPlot(width, height, n, { min: 0, max: 100 }, pad)
  const hover = useHoverIndex(plot)
  const { x, y, plotW: w } = plot
  const follow = hover.index != null
  const t = follow ? floatIndexAt(hover.mouseX - pad.left, plot.plotW, n) : 0
  const nlTip = follow ? lerpAt(hist.map((p) => p.netLong ?? 0), t) : 0
  const pcTip = follow ? lerpAt(hist.map((p) => p.percentile ?? 50), t) : 0
  const followHover = { ...hover, freeX: true }

  const nl = linePath(
    hist.map((p) => p.netLong),
    x,
    y,
  )
  const pc = linePath(
    hist.map((p) => p.percentile),
    x,
    y,
  )

  const xTicks: number[] = []
  if (n > 0) {
    const step = Math.max(1, Math.ceil((n - 1) / 5))
    for (let i = 0; i < n; i += step) xTicks.push(i)
    if (xTicks[xTicks.length - 1] !== n - 1) xTicks.push(n - 1)
  }

  const point = hover.index != null ? hist[hover.index] : null

  return (
    <div ref={ref} className={cn('relative', tall ? 'h-[280px] w-full' : 'h-[180px] w-full')}>
      {plot.ready && (
        <svg width={width} height={height}>
          <rect x={pad.left} y={y(100)} width={w} height={y(90) - y(100)} fill="rgb(var(--down) / 0.14)" />
          <rect x={pad.left} y={y(10)} width={w} height={y(0) - y(10)} fill="rgb(var(--down) / 0.14)" />
          {[0, 50, 100].map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={pad.left + w} y1={y(t)} y2={y(t)} stroke="#1E1E24" />
              <text x={pad.left - 4} y={y(t) + 3} textAnchor="end" fontSize={9} fill="#85859A" style={AXIS_FONT}>
                {t}
              </text>
            </g>
          ))}
          <defs>
            <HoverXClip id={`${uid}-hover-clip`} plot={plot} mouseX={hover.mouseX} active={follow} />
          </defs>
          <g clipPath={follow ? `url(#${uid}-hover-clip)` : undefined}>
            <path d={nl} fill="none" stroke={NL} strokeWidth={1.5} />
            <path d={pc} fill="none" stroke={PCT} strokeWidth={1.5} />
          </g>
          {xTicks.map((i) => (
            <text key={i} x={x(i)} y={height - 4} textAnchor="middle" fontSize={8} fill="#85859A" style={AXIS_FONT}>
              {mmYy(hist[i].date)}
            </text>
          ))}
          <HoverCrosshair plot={plot} hover={followHover} />
          {follow && (
            <g pointerEvents="none">
              <rect {...squareMarker(hover.mouseX, y(nlTip), 5)} fill={NL} />
              <rect {...squareMarker(hover.mouseX, y(pcTip), 5)} fill={PCT} />
            </g>
          )}
          <HoverCapture plot={plot} hover={hover} />
        </svg>
      )}
      {point && plot.ready && (
        <ChartTooltip anchorX={hover.mouseX} containerWidth={width} top={pad.top}>
          <TooltipHeader>{mmYy(point.date)}</TooltipHeader>
          <TooltipRow color={NL} label="Long % of OI" value={`${nlTip.toFixed(1)}%`} />
          <TooltipRow color={PCT} label="Percentile" value={pcTip.toFixed(1)} />
        </ChartTooltip>
      )}
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' | 'muted' }) {
  return (
    <div className="bg-bg-input/40 px-2 py-1.5">
      <div className="text-section-label text-text-secondary">{label}</div>
      <div
        className={cn(
          'tnum text-value-sm',
          tone === 'up' && 'text-up',
          tone === 'down' && 'text-down',
          tone === 'muted' && 'text-text-secondary',
          !tone && 'text-text-primary',
        )}
      >
        {value}
      </div>
    </div>
  )
}

export default function CotDrawer({ row, reportDate, onClose, embedded }: CotDrawerProps) {
  const oiTone = row.oiTrend === 'EXPANDING' ? 'up' : row.oiTrend === 'CONTRACTING' ? 'down' : 'muted'
  return (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col',
        embedded ? 'w-full' : 'ui-glass-soft w-[320px]',
      )}
    >
      <header className="flex shrink-0 items-start justify-between gap-2 px-3 py-2">
        <div>
          <div className="text-label-sm font-semibold text-text-primary">
            {row.key} <span className="text-text-secondary">— {row.label}</span>
          </div>
          <div className="mt-0.5 text-mono-sm text-text-secondary">
            {CLASS_LABEL[row.klass]} · Report {reportDate}
          </div>
        </div>
        {onClose && !embedded && (
        <button
          type="button"
          onClick={onClose}
          className="flex h-6 w-6 items-center justify-center text-text-secondary hover:text-text-primary"
          aria-label={`Close ${row.key}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="mb-1.5 flex items-center gap-3 text-mono-sm text-text-secondary">
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-3" style={{ background: NL }} />
            Long % of OI
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-3" style={{ background: PCT }} />
            Percentile
          </span>
        </div>
        <InstrumentChart row={row} tall={embedded} />

        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <Stat label="Percentile" value={String(row.percentile)} />
          <Stat label="Z-Score" value={formatSigned(row.zScore, 2)} />
          <Stat label="Long % of OI" value={`${row.netLong.toFixed(1)}%`} />
          <Stat label="Net bias" value={formatSigned(row.netBias, 2)} />
          <Stat label="Velocity" value={formatSigned(row.velocity, 2)} tone={row.velocity > 0 ? 'up' : row.velocity < 0 ? 'down' : 'muted'} />
          <Stat label="Accel" value={formatSigned(row.accel, 2)} tone={row.accel > 0 ? 'up' : row.accel < 0 ? 'down' : 'muted'} />
          <Stat
            label="Streak"
            value={row.streak === 0 ? '—' : `${row.streak > 0 ? '+' : '−'}${Math.abs(row.streak)}w`}
            tone={row.streak > 0 ? 'up' : row.streak < 0 ? 'down' : 'muted'}
          />
          <Stat label="ΔL" value={formatInt(row.dL)} tone={row.dL >= 0 ? 'up' : 'down'} />
          <Stat label="ΔS" value={formatInt(row.dS)} tone={row.dS <= 0 ? 'up' : 'down'} />
          <Stat label="OI" value={Math.round(row.oi).toLocaleString('en-US')} />
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className={cn('inline-flex h-5 items-center px-1.5 text-[10px] font-bold uppercase', extremeStyle(row.extreme, row.extremeEntered))}>
            {row.extreme}
            {row.extremeEntered ? ' •' : ''}
          </span>
          <span className={cn('inline-flex h-5 items-center px-1.5 text-[10px] font-bold uppercase', flowStyle(row.flow))}>
            {row.flow}
          </span>
          <span className={cn('inline-flex h-5 items-center px-1.5 text-[10px] font-bold uppercase', reversalStyle(row.reversal))}>
            REV: {row.reversal}
          </span>
          <span
            className={cn(
              'inline-flex h-5 items-center px-1.5 text-[10px] font-bold uppercase',
              oiTone === 'up' && 'border border-up text-up',
              oiTone === 'down' && 'border border-down text-down',
              oiTone === 'muted' && 'border border-border-strong text-text-secondary',
            )}
          >
            OI: {row.oiTrend} ({formatSigned(row.oiChangePct, 1)}%)
          </span>
        </div>

        {row.reversal !== 'LOW' && row.reversalFactors.length > 0 && (
          <div className="mt-3">
            <div className="text-section-label text-text-secondary">Reversal factors</div>
            <ul className="mt-1 flex flex-col gap-0.5">
              {row.reversalFactors.map((f) => (
                <li key={f} className="text-mono-sm text-text-secondary">
                  · {f}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  )
}
