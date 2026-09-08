import { cn } from '@/lib/utils'
import {
  classColor,
  formatScore,
  formatVel,
  signedColor,
  type TrendMatrix,
} from './shared'

export default function Bandeau({
  data,
  classFilter,
  onClass,
  onOpen,
}: {
  data: TrendMatrix
  classFilter: string | null
  onClass: (klass: string | null) => void
  onOpen: (key: string) => void
}) {
  const regimeColor =
    data.regime === 'RISK-ON' ? '#10B981' : data.regime === 'RISK-OFF' ? '#DC2626' : '#3B82F6'

  return (
    <div className="grid grid-cols-12 gap-0 ui-card">
      <div className="col-span-12 flex flex-col justify-center border-b border-border px-4 py-3 lg:col-span-2 lg:border-b-0 lg:border-r">
        <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-text-secondary">Regime</div>
        <div className="text-xl font-bold uppercase tracking-wide" style={{ color: regimeColor }}>
          {data.regime}
        </div>
        <div className="mt-1 tnum text-[10px] text-text-disabled">
          risk-on avg {formatScore(data.riskOnAvg)} n={data.riskOnN}
        </div>
        <div className="tnum text-[10px] text-text-disabled">
          risk-off avg {formatScore(data.riskOffAvg)} n={data.riskOffN}
        </div>
      </div>

      <div className="col-span-12 flex flex-wrap items-stretch gap-0 border-b border-border lg:col-span-7 lg:border-b-0 lg:border-r">
        {data.classes.map((c) => {
          const active = classFilter === c.klass
          return (
            <button
              key={c.klass}
              type="button"
              onClick={() => onClass(active ? null : c.klass)}
              className={cn(
                'flex min-w-[110px] flex-1 flex-col items-start border-r border-border px-3 py-3 text-left last:border-r-0',
                active ? 'bg-bg-input' : 'hover:bg-bg-input/60',
              )}
            >
              <div className="flex items-center gap-1.5">
                <span className="h-3 w-0.5" style={{ background: classColor(c.klass) }} />
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-text-secondary">
                  {c.klass}
                </span>
              </div>
              <div className="tnum mt-1 text-value-sm" style={{ color: signedColor(c.avg) }}>
                {formatScore(c.avg)}
              </div>
              <div className="tnum text-[10px] text-text-disabled">
                {c.up}↑ {c.down}↓ /{c.total}
              </div>
            </button>
          )
        })}
      </div>

      <div className="col-span-12 grid grid-cols-2 gap-0 lg:col-span-3">
        <MoverList title="Top Bull" items={data.topBull} onOpen={onOpen} />
        <MoverList title="Top Bear" items={data.topBear} onOpen={onOpen} bear />
      </div>
    </div>
  )
}

function MoverList({
  title,
  items,
  onOpen,
  bear,
}: {
  title: string
  items: TrendMatrix['topBull']
  onOpen: (key: string) => void
  bear?: boolean
}) {
  return (
    <div className={cn('px-3 py-2', !bear && 'border-r border-border')}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-text-secondary">{title}</div>
      <div className="mt-1 flex flex-col gap-0.5">
        {items.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => onOpen(m.key)}
            className="flex items-baseline justify-between gap-2 text-left hover:bg-bg-input"
          >
            <span className="truncate text-[11px] text-text-primary">{m.key}</span>
            <span className="tnum shrink-0 text-[11px]" style={{ color: signedColor(m.overall) }}>
              {formatScore(m.overall)}{' '}
              <span className="text-text-disabled">{formatVel(m.vel)}</span> {m.verdict}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
