import Sparkline from '@/components/macro/chart/Sparkline'
import { regionFlagSrc } from '@/lib/flags'
import { cn } from '@/lib/utils'
import { BipolarBar } from './BipolarBar'
import {
  CLASS_SHORT,
  classColor,
  formatScore,
  formatVel,
  pairFlags,
  signedColor,
  type TrendRow,
} from './shared'

type Col =
  | 'overall'
  | 'verdict'
  | 'spark'
  | 'momentum'
  | 'MACRO'
  | 'POS'
  | 'RISK'
  | 'FLOW'

const COLS: { id: Col; label: string }[] = [
  { id: 'overall', label: 'Overall' },
  { id: 'verdict', label: 'Verdict' },
  { id: 'spark', label: '30d' },
  { id: 'momentum', label: 'Momentum' },
  { id: 'MACRO', label: 'Macro' },
  { id: 'POS', label: 'Pos' },
  { id: 'RISK', label: 'Risk' },
  { id: 'FLOW', label: 'Flow' },
]

export default function MatrixTable({
  rows,
  sort,
  dir,
  onSort,
  openKeys,
  onOpen,
}: {
  rows: TrendRow[]
  sort: Col
  dir: 'asc' | 'desc'
  onSort: (id: Col) => void
  openKeys: string[]
  onOpen: (key: string) => void
}) {
  return (
    <div className="ui-card min-w-0 overflow-x-auto">
      <table className="w-full min-w-[960px] border-collapse text-left">
        <thead>
          <tr className="border-b border-border text-[10px] font-semibold uppercase tracking-[0.08em] text-text-secondary">
            <th className="px-3 py-2 font-semibold">Asset</th>
            {COLS.map((c) => (
              <th key={c.id} className="px-2 py-2 font-semibold">
                <button
                  type="button"
                  onClick={() => onSort(c.id)}
                  className={cn(
                    'uppercase tracking-[0.08em] hover:text-text-primary',
                    sort === c.id ? 'text-text-primary' : 'text-text-secondary',
                  )}
                >
                  {c.label}
                  {sort === c.id ? (dir === 'desc' ? ' ↓' : ' ↑') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.key}
              onClick={() => onOpen(r.key)}
              className={cn(
                'cursor-pointer border-b border-border/70 last:border-b-0 hover:bg-bg-input/70',
                openKeys.includes(r.key) && 'bg-bg-input',
              )}
            >
              <td className="px-3 py-2">
                <AssetCell row={r} />
              </td>
              <td className="px-2 py-2">
                <div className="tnum text-value-sm" style={{ color: signedColor(r.overall) }}>
                  {formatScore(r.overall)}
                </div>
                <BipolarBar value={r.overall} className="mt-1 w-16" />
              </td>
              <td className="px-2 py-2">
                <span
                  className="border px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                  style={{
                    color: signedColor(Math.abs(r.overall) < 20 ? 0 : r.overall),
                    borderColor: 'currentColor',
                  }}
                >
                  {r.verdict}
                </span>
              </td>
              <td className="w-28 px-2 py-1">
                <Sparkline
                  data={r.spark30.map((v, i) => ({ label: String(i), value: v }))}
                  color={signedColor(r.overall)}
                  baseline={0}
                  interactive={false}
                  className="h-8"
                  format={(v) => formatScore(v)}
                />
              </td>
              <td className="px-2 py-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[10px]" style={{ color: signedColor(r.vel) }}>
                    {r.vel > 0.4 ? '▲' : r.vel < -0.4 ? '▼' : '—'}
                  </span>
                  <span className="tnum text-[12px]" style={{ color: signedColor(r.vel) }}>
                    {formatVel(r.vel)}
                  </span>
                  <span className="tnum text-[10px] text-text-disabled">P{r.pct}</span>
                </div>
              </td>
              {(['MACRO', 'POS', 'RISK', 'FLOW'] as const).map((id) => {
                const cat = r.categories.find((c) => c.id === id)
                if (!cat || cat.score == null) {
                  return (
                    <td key={id} className="px-2 py-2">
                      <span className="text-[11px] text-text-disabled">N/A</span>
                    </td>
                  )
                }
                return (
                  <td key={id} className="px-2 py-2">
                    <div className="flex items-baseline gap-2">
                      <span className="tnum text-[12px]" style={{ color: signedColor(cat.score) }}>
                        {formatScore(cat.score)}
                      </span>
                      {cat.delta != null && (
                        <span className="tnum text-[10px] text-text-disabled">{formatVel(cat.delta)}</span>
                      )}
                    </div>
                    <BipolarBar value={cat.score} className="mt-1 w-14" />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AssetCell({ row }: { row: TrendRow }) {
  const flags = pairFlags(row.key)
  return (
    <div className="flex items-center gap-2">
      <span className="h-8 w-0.5 shrink-0" style={{ background: classColor(row.klass) }} />
      {flags ? (
        <span className="flex shrink-0 gap-0.5">
          {flags.map((cc) => {
            const src = regionFlagSrc(cc)
            return src ? <img key={cc} src={src} alt="" className="h-3 w-[16px]" /> : null
          })}
        </span>
      ) : (
        <span
          className="w-7 shrink-0 text-[9px] font-semibold uppercase tracking-wide text-text-disabled"
        >
          {CLASS_SHORT[row.klass] ?? row.klass}
        </span>
      )}
      <div className="min-w-0">
        <div className="truncate text-[12px] text-text-primary">{row.label}</div>
        <div className="truncate text-[10px] text-text-disabled">{row.name}</div>
      </div>
    </div>
  )
}

export type { Col }
