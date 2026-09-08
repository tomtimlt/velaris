import { relTime, type LiveLayerId } from './shared'

export type LayerHealth = {
  id: LiveLayerId
  label: string
  loading: boolean
  error: boolean
  stale?: boolean
  updatedAt?: number
  attribution?: string
  onRetry?: () => void
}

export default function MapStatus({ layers }: { layers: LayerHealth[] }) {
  const visible = layers.filter((l) => l.loading || l.error || l.stale)
  if (visible.length === 0) return null
  return (
    <div className="pointer-events-auto absolute bottom-8 right-12 z-10 max-w-[280px] ui-glass px-3 py-2">
      {visible.map((l) => (
        <div key={l.id} className="flex items-start justify-between gap-2 py-0.5 text-[10px]">
          <div className="min-w-0">
            <span className="font-semibold uppercase tracking-[0.06em] text-text-secondary">{l.label}</span>
            {l.loading && <span className="ml-1.5 text-text-disabled">loading…</span>}
            {l.error && <span className="ml-1.5 text-down">unavailable</span>}
            {l.stale && !l.error && <span className="ml-1.5 text-warn">stale</span>}
            {l.updatedAt != null && !l.loading && (
              <div className="text-text-disabled">{relTime(new Date(l.updatedAt).toISOString())}</div>
            )}
            {l.attribution && <div className="text-text-disabled">{l.attribution}</div>}
          </div>
          {l.error && l.onRetry && (
            <button type="button" className="shrink-0 text-accent hover:underline" onClick={l.onRetry}>
              Retry
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
