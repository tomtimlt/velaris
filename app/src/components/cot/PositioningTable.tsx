import { cn } from '@/lib/utils'
import { formatSigned } from '@/components/macro/utils'
import {
  dirGlyph,
  extremeStyle,
  flowStyle,
  formatInt,
  netLongBg,
  reversalStyle,
  CLASS_LABEL,
  type CotTableRow,
} from './shared'

type SortKey =
  | 'klass'
  | 'key'
  | 'chg'
  | 'netLong'
  | 'percentile'
  | 'extreme'
  | 'velocity'
  | 'flow'
  | 'reversal'
  | 'streak'
  | 'dL'
  | 'dS'

interface PositioningTableProps {
  rows: CotTableRow[]
  showClass: boolean
  sortKey: SortKey
  sortDir: 'asc' | 'desc'
  onSort: (key: SortKey) => void
  hoverKey: string | null
  onHover: (key: string | null) => void
  onOpen: (key: string) => void
  activeKeys: string[]
}

function Th({
  k,
  label,
  sortKey,
  sortDir,
  onSort,
  align = 'left',
}: {
  k: SortKey
  label: string
  sortKey: SortKey
  sortDir: 'asc' | 'desc'
  onSort: (key: SortKey) => void
  align?: 'left' | 'right'
}) {
  const active = sortKey === k
  return (
    <th className={cn('px-2 py-1.5', align === 'right' ? 'text-right' : 'text-left')}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          'text-section-label uppercase transition-colors duration-100 hover:text-text-primary',
          active ? 'text-accent' : 'text-text-secondary',
        )}
      >
        {label}
        {active && <span className="ml-1">{sortDir === 'desc' ? '▼' : '▲'}</span>}
      </button>
    </th>
  )
}

function PercentileBar({ pct }: { pct: number }) {
  return (
    <div
      className="relative h-3 w-full min-w-[88px]"
      style={{
        background:
          'linear-gradient(to right, #DC2626 0%, #DC2626 10%, #F59E0B 10%, #F59E0B 25%, #525252 25%, #525252 75%, #F59E0B 75%, #F59E0B 90%, #DC2626 90%, #DC2626 100%)',
      }}
      title={`p${pct}`}
    >
      <span
        className="absolute top-[-2px] h-[16px] w-[2px] bg-white"
        style={{ left: `calc(${pct}% - 1px)` }}
      />
    </div>
  )
}

export default function PositioningTable({
  rows,
  showClass,
  sortKey,
  sortDir,
  onSort,
  hoverKey,
  onHover,
  onOpen,
  activeKeys,
}: PositioningTableProps) {
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full min-w-[980px] border-collapse text-mono-sm">
        <thead className="sticky top-0 z-20 bg-bg-panel">
          <tr className="border-b border-border">
            {showClass && (
              <Th k="klass" label="Class" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            )}
            <th className="sticky left-0 z-30 bg-bg-panel px-2 py-1.5 text-left">
              <button
                type="button"
                onClick={() => onSort('key')}
                className={cn(
                  'text-section-label uppercase transition-colors duration-100 hover:text-text-primary',
                  sortKey === 'key' ? 'text-accent' : 'text-text-secondary',
                )}
              >
                Contract
                {sortKey === 'key' && <span className="ml-1">{sortDir === 'desc' ? '▼' : '▲'}</span>}
              </button>
            </th>
            <Th k="chg" label="Chg" sortKey={sortKey} sortDir={sortDir} onSort={onSort} align="right" />
            <Th k="netLong" label="Long % of OI" sortKey={sortKey} sortDir={sortDir} onSort={onSort} align="right" />
            <Th k="percentile" label="Percentile" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <Th k="extreme" label="Extreme" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <Th k="velocity" label="Velocity" sortKey={sortKey} sortDir={sortDir} onSort={onSort} align="right" />
            <Th k="flow" label="Flow" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <Th k="reversal" label="Reversal" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <Th k="streak" label="Streak" sortKey={sortKey} sortDir={sortDir} onSort={onSort} align="right" />
            <Th k="dL" label="ΔL" sortKey={sortKey} sortDir={sortDir} onSort={onSort} align="right" />
            <Th k="dS" label="ΔS" sortKey={sortKey} sortDir={sortDir} onSort={onSort} align="right" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const active = activeKeys.includes(r.key) || hoverKey === r.key
            const chgUp = r.chg > 0.05
            const velUp = r.velocity > 0.05
            return (
              <tr
                key={r.key}
                onMouseEnter={() => onHover(r.key)}
                onMouseLeave={() => onHover(null)}
                onClick={() => onOpen(r.key)}
                className={cn(
                  'cursor-pointer border-b border-border/60 transition-colors duration-100',
                  active ? 'bg-bg-panel-raised' : 'hover:bg-bg-panel-raised/60',
                )}
              >
                {showClass && (
                  <td className="whitespace-nowrap px-2 py-1.5 text-text-secondary">
                    {CLASS_LABEL[r.klass] ?? r.klass.toUpperCase()}
                  </td>
                )}
                <td className="sticky left-0 z-10 whitespace-nowrap bg-bg-panel px-2 py-1.5 font-semibold text-text-primary">
                  {r.key}
                </td>
                <td
                  className={cn(
                    'tnum whitespace-nowrap px-2 py-1.5 text-right',
                    chgUp ? 'text-up' : r.chg < -0.05 ? 'text-down' : 'text-text-secondary',
                  )}
                >
                  {dirGlyph(r.chg)} {formatSigned(r.chg, 1)}
                </td>
                <td className="tnum px-2 py-1.5 text-right text-text-primary" style={{ background: netLongBg(r.netLong) }}>
                  {r.netLong.toFixed(1)}%
                </td>
                <td className="px-2 py-1.5">
                  <PercentileBar pct={r.percentile} />
                </td>
                <td className="px-2 py-1.5">
                  <span
                    className={cn(
                      'inline-flex h-5 items-center px-1.5 text-[10px] font-bold uppercase',
                      extremeStyle(r.extreme, r.extremeEntered),
                    )}
                  >
                    {r.extreme}
                    {r.extremeEntered ? ' •' : ''}
                  </span>
                </td>
                <td
                  className={cn(
                    'tnum whitespace-nowrap px-2 py-1.5 text-right',
                    velUp ? 'text-up' : r.velocity < -0.05 ? 'text-down' : 'text-text-secondary',
                  )}
                >
                  {dirGlyph(r.velocity)} {Math.abs(r.velocity).toFixed(2)}
                </td>
                <td className="px-2 py-1.5">
                  <span className={cn('inline-flex h-5 items-center px-1.5 text-[10px] font-bold uppercase', flowStyle(r.flow))}>
                    {r.flow}
                  </span>
                </td>
                <td className="px-2 py-1.5">
                  <span
                    className={cn(
                      'inline-flex h-5 items-center px-1.5 text-[10px] font-bold uppercase',
                      reversalStyle(r.reversal),
                    )}
                  >
                    {r.reversal}
                  </span>
                </td>
                <td
                  className={cn(
                    'tnum px-2 py-1.5 text-right',
                    r.streak > 0 ? 'text-up' : r.streak < 0 ? 'text-down' : 'text-text-secondary',
                  )}
                >
                  {r.streak === 0 ? '—' : `${r.streak > 0 ? '+' : '−'}${Math.abs(r.streak)}w`}
                </td>
                <td className={cn('tnum px-2 py-1.5 text-right', r.dL >= 0 ? 'text-up' : 'text-down')}>
                  {formatInt(r.dL)}
                </td>
                <td className={cn('tnum px-2 py-1.5 text-right', r.dS <= 0 ? 'text-up' : 'text-down')}>
                  {formatInt(r.dS)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="px-2 py-1.5 text-[10px] leading-4 text-text-disabled">
        Long % of OI is speculative longs / (longs + shorts). 50 is flat. Net bias = (share − 50) /
        50.
      </p>
    </div>
  )
}

export type { SortKey }
