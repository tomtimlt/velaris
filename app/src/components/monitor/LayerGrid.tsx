import { cn } from '@/lib/utils'
import { LAYER_META, type LiveLayerId } from './shared'

export default function LayerGrid({
  active,
  onToggle,
}: {
  active: Record<LiveLayerId, boolean>
  onToggle: (id: LiveLayerId) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      {LAYER_META.map((l) => {
        const on = active[l.id]
        const live = l.wired && on
        return (
          <button
            key={l.id}
            type="button"
            disabled={!l.wired}
            title={l.label}
            onClick={() => l.wired && onToggle(l.id)}
            className={cn(
              'flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.06em]',
              l.wired ? 'text-text-secondary hover:text-text-primary' : 'cursor-not-allowed text-text-disabled',
              live && 'text-text-primary',
            )}
          >
            <span
              className={cn(
                'inline-block h-1.5 w-1.5',
                !l.wired && 'border border-text-disabled bg-transparent',
                l.wired && on && (l.id === 'ticker' || l.id === 'live' ? 'bg-up' : 'bg-down'),
                l.wired && !on && 'bg-[#5A2020]',
              )}
            />
            {l.label}
          </button>
        )
      })}
    </div>
  )
}
