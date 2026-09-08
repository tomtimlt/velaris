import { cn } from '@/lib/utils'
import {
  LINE_TONE,
  VERDICT_STYLE,
  flagClass,
  relTime,
  IMPORTANCE_COLOR,
  type CountryOverview,
  type GeoArticle,
  type Mode,
} from './shared'
import type { ReactNode } from 'react'

function CardShell({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <div className="relative w-[280px] ui-glass">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute right-2 top-2 z-10 text-text-secondary hover:text-text-primary"
          aria-label="Close"
        >
          ×
        </button>
      )}
      {children}
    </div>
  )
}

export function EconCard({
  overview,
  locked,
  onClose,
}: {
  overview: CountryOverview
  locked?: boolean
  onClose?: () => void
}) {
  return (
    <CardShell onClose={locked ? onClose : undefined}>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 pr-7">
        <span className={cn(flagClass(overview.iso2), 'shrink-0')} />
        <span className="truncate text-body-strong text-text-primary">{overview.name}</span>
        <span
          className={cn(
            'ml-auto shrink-0 px-1.5 py-0.5 text-[10px] font-semibold uppercase',
            VERDICT_STYLE[overview.verdict],
            overview.dotted && 'border-dashed',
          )}
          title={`${Math.round(overview.freshShare * 100)}% fresh`}
        >
          {overview.verdict === 'insufficient' ? 'N/A' : overview.verdict}
        </span>
      </div>
      <div className="flex flex-col">
        {overview.lines.map((l) => (
          <div key={l.key} className="flex items-baseline gap-2 border-b border-border px-3 py-1.5 last:border-b-0">
            <span className={cn('h-8 w-0.5 shrink-0', LINE_TONE[l.tone])} />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-[0.06em] text-text-secondary">{l.label}</div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="tnum text-value-sm text-text-primary">
                  {l.value == null ? '—' : `${l.value.toFixed(1)}${l.unit === '% GDP' ? '' : ''}`}
                  {l.value != null && <span className="ml-1 text-[10px] text-text-muted">{l.unit}</span>}
                </span>
                <span className={cn('tnum text-[10px]', l.stale ? 'text-accent' : 'text-text-disabled')}>
                  {l.period ?? ''}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </CardShell>
  )
}

export function NewsCard({
  name,
  iso2,
  articles,
  locked,
  onClose,
}: {
  name: string
  iso2: string
  articles: GeoArticle[]
  locked?: boolean
  onClose?: () => void
}) {
  const shown = articles.slice(0, 5)
  const more = articles.length - shown.length
  return (
    <CardShell onClose={locked ? onClose : undefined}>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 pr-7">
        <span className={cn(flagClass(iso2), 'shrink-0')} />
        <span className="truncate text-body-strong text-text-primary">{name}</span>
        <span className="ml-auto tnum text-[11px] text-text-secondary">{articles.length} article{articles.length === 1 ? '' : 's'}</span>
      </div>
      <div className="flex max-h-[280px] flex-col gap-2 overflow-y-auto p-2">
        {shown.map((a) => (
          <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="block hover:bg-bg-input">
            <div className="flex gap-2 px-1 py-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0" style={{ background: IMPORTANCE_COLOR[a.importance] }} />
              <div className="min-w-0">
                <div className="line-clamp-2 text-[12px] text-text-primary">{a.title}</div>
                <div className="text-[10px] text-text-disabled">
                  {a.source} · {relTime(a.ts)}
                </div>
              </div>
            </div>
          </a>
        ))}
        {more > 0 && <div className="px-2 pb-1 text-[11px] text-text-secondary">+{more} more</div>}
        {shown.length === 0 && <div className="px-2 py-3 text-[12px] text-text-secondary">No dispatches in this window.</div>}
      </div>
    </CardShell>
  )
}

export default function CountryCards({
  mode,
  hover,
  locked,
  hoverNews,
  lockedNews,
  onUnlock,
}: {
  mode: Mode
  hover: CountryOverview | null
  locked: CountryOverview[]
  hoverNews: { iso2: string; name: string; articles: GeoArticle[] } | null
  lockedNews: { iso2: string; name: string; articles: GeoArticle[] }[]
  onUnlock: (iso2: string) => void
}) {
  const lockedIds = new Set(locked.map((o) => o.iso2))
  const lockedNewsIds = new Set(lockedNews.map((n) => n.iso2))
  const showHover = hover && !lockedIds.has(hover.iso2)
  const showHoverNews = hoverNews && !lockedNewsIds.has(hoverNews.iso2)
  return (
    <div className="pointer-events-auto flex flex-col gap-2">
      {mode === 'econ' ? (
        <>
          {locked.map((o) => (
            <EconCard key={o.iso2} overview={o} locked onClose={() => onUnlock(o.iso2)} />
          ))}
          {showHover && <EconCard overview={hover} />}
        </>
      ) : (
        <>
          {lockedNews.map((n) => (
            <NewsCard
              key={n.iso2}
              name={n.name}
              iso2={n.iso2}
              articles={n.articles}
              locked
              onClose={() => onUnlock(n.iso2)}
            />
          ))}
          {showHoverNews && (
            <NewsCard name={hoverNews.name} iso2={hoverNews.iso2} articles={hoverNews.articles} />
          )}
        </>
      )}
    </div>
  )
}
