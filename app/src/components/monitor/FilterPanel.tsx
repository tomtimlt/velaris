import { cn } from '@/lib/utils'
import { relTime, IMPORTANCE_CHIPS, type Importance, type Mode } from './shared'

export default function FilterPanel({
  mode,
  newsOn,
  importance,
  onImportance,
  windowHours,
  onWindow,
  updatedAt,
}: {
  mode: Mode
  newsOn: boolean
  importance: Importance[]
  onImportance: (next: Importance[]) => void
  windowHours: 1 | 6 | 12 | 24
  onWindow: (h: 1 | 6 | 12 | 24) => void
  updatedAt?: number
}) {
  const toggle = (id: Importance) => {
    const has = importance.includes(id)
    if (has && importance.length === 1) return
    onImportance(has ? importance.filter((x) => x !== id) : [...importance, id])
  }

  if (!newsOn && mode !== 'news') return null

  if (!newsOn) {
    return (
      <div className="pointer-events-auto absolute left-3 top-3 z-10 w-[240px] ui-glass p-2">
        <div className="text-[11px] text-text-secondary">Turn on NEWS to filter the tape.</div>
      </div>
    )
  }

  return (
    <div className="pointer-events-auto absolute left-3 top-3 z-10 w-[240px] ui-glass">
      <div className="flex flex-col gap-2 p-2">
        <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-text-secondary">Importance</div>
        <div className="flex gap-1">
          {IMPORTANCE_CHIPS.map((c) => {
            const on = importance.includes(c.id)
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggle(c.id)}
                className={cn('h-6 w-6 text-[11px] font-bold', on ? 'text-white' : 'opacity-30')}
                style={{ background: c.color }}
              >
                {c.letter}
              </button>
            )
          })}
        </div>
        <label className="flex items-center justify-between gap-2 text-[11px] text-text-secondary">
          Window
          <select
            value={String(windowHours)}
            onChange={(e) => onWindow(Number(e.target.value) as 1 | 6 | 12 | 24)}
            className="h-7 border border-border bg-bg-input px-1 text-[11px] text-text-primary"
          >
            <option value="1">1 hour</option>
            <option value="6">6 hours</option>
            <option value="12">12 hours</option>
            <option value="24">24 hours</option>
          </select>
        </label>
        {updatedAt != null && (
          <div className="text-[10px] text-text-disabled">{relTime(new Date(updatedAt).toISOString())}</div>
        )}
      </div>
    </div>
  )
}
