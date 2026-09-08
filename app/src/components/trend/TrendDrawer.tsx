import { X } from 'lucide-react'
import Sparkline from '@/components/macro/chart/Sparkline'
import { cn } from '@/lib/utils'
import { BipolarBar } from './BipolarBar'
import {
  classColor,
  formatScore,
  formatVel,
  signedColor,
  type TrendFactor,
  type TrendRow,
} from './shared'

const SEV_COLOR: Record<string, string> = {
  NOMINAL: '#6A7380',
  ELEVATED: '#C8A000',
  MEDIUM: '#FF8A1F',
  HIGH: '#FF8A1F',
  CRITICAL: '#DC2626',
}

export default function TrendDrawer({
  row,
  onClose,
}: {
  row: TrendRow
  onClose: () => void
}) {
  return (
    <aside className="ui-card flex w-[340px] shrink-0 flex-col">
      <header className="flex items-start justify-between gap-2 border-b border-border px-3 py-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-0.5" style={{ background: classColor(row.klass) }} />
            <span className="text-body-strong text-text-primary">{row.label}</span>
            <span className="text-[11px] text-text-disabled">{row.name}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="tnum text-2xl font-semibold" style={{ color: signedColor(row.overall) }}>
              {formatScore(row.overall)}
            </span>
            <span
              className="border px-1.5 py-0.5 text-[10px] font-semibold uppercase"
              style={{ color: signedColor(Math.abs(row.overall) < 20 ? 0 : row.overall), borderColor: 'currentColor' }}
            >
              {row.verdict}
            </span>
          </div>
          <div className="mt-1 flex gap-3 tnum text-[10px] text-text-secondary">
            <span>
              VEL <span style={{ color: signedColor(row.vel) }}>{formatVel(row.vel)}</span>
            </span>
            <span>
              ACC <span style={{ color: signedColor(row.acc) }}>{formatVel(row.acc)}</span>
            </span>
            <span>P{row.pct}</span>
          </div>
        </div>
        <button type="button" onClick={onClose} className="text-text-secondary hover:text-text-primary" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="border-b border-border px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-text-secondary">
            90-day score history
          </div>
          <Sparkline
            data={row.history90.map((h) => ({ label: h.date.slice(5), value: h.value }))}
            color={signedColor(row.overall)}
            baseline={0}
            className="mt-1 h-24"
            format={(v) => formatScore(v)}
          />
        </div>

        {row.categories.map((cat) => (
          <section key={cat.id} className="border-b border-border px-3 py-3 last:border-b-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-text-primary">{cat.id}</span>
              {cat.score == null ? (
                <span className="text-[11px] text-text-disabled">N/A</span>
              ) : (
                <span className="tnum text-[13px]" style={{ color: signedColor(cat.score) }}>
                  {formatScore(cat.score)}
                  {cat.delta != null && (
                    <span className="ml-1 text-[10px] text-text-disabled">{formatVel(cat.delta)}</span>
                  )}
                </span>
              )}
            </div>
            {cat.score != null && <BipolarBar value={cat.score} className="mt-1" />}
            <p className="mt-1 text-[11px] leading-4 text-text-disabled">{cat.blurb}</p>
            {cat.score == null && (
              <p className="mt-1 text-[11px] text-text-disabled">No applicable factor — weight redistributed.</p>
            )}
            <div className="mt-2 flex flex-col gap-2">
              {cat.factors.map((f) => (
                <FactorRow key={f.id} f={f} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </aside>
  )
}

function FactorRow({ f }: { f: TrendFactor }) {
  return (
    <div className="border border-border/80 px-2 py-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] text-text-primary">{f.name}</span>
        <span className="tnum text-[11px]" style={{ color: signedColor(f.z) }}>
          z {f.z >= 0 ? '+' : '−'}
          {Math.abs(f.z).toFixed(2)}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <span className="tnum text-[10px] text-text-disabled">P{f.pct}</span>
        <span className="tnum text-[10px] text-text-disabled">n={f.n}</span>
        <span
          className={cn('border px-1 text-[9px] font-semibold uppercase')}
          style={{ color: SEV_COLOR[f.severity], borderColor: 'currentColor' }}
        >
          {f.severity}
        </span>
        {f.drivers.map((d) => (
          <span key={d} className="border border-border px-1 text-[9px] uppercase text-text-disabled">
            {d}
          </span>
        ))}
      </div>
    </div>
  )
}
