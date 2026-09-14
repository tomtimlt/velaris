import { useEffect, useMemo, useRef, useState } from 'react'
import { pausedOnError } from '../hooks'
import { motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '../Panel'
import Skeleton from '../Skeleton'
import { timeLabel } from '../chart/format'
import SegmentedControl from '../primitives/SegmentedControl'
import EmptyState from '../primitives/EmptyState'

type Filter = 'all' | 'urgent'

function SquawkSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 10 }).map((_, i) => (
        <Skeleton key={i} className="h-6 w-full" />
      ))}
    </div>
  )
}

/** Stable identity for a headline across refreshes. */
const idOf = (item: { ts: string; title: string }) => `${item.ts}|${item.title}`

/** How long an arriving headline stays marked. */
const NEW_FOR_MS = 30_000

/** Live newswire feed. Urgent headlines are highlighted and filterable. */
export default function SquawkPanel({ className, bare }: { className?: string; bare?: boolean }) {
  const [filter, setFilter] = useState<Filter>('all')
  const query = trpc.live.squawk.useQuery(undefined, { refetchInterval: pausedOnError(60_000) })

  const all = useMemo(() => query.data?.items ?? [], [query.data])

  /**
   * Headlines that arrived since the previous poll.
   *
   * A feed that silently reorders itself gives the reader no way to tell what
   * just printed, which is the only thing that matters on a squawk. The first
   * load is excluded — everything would be "new".
   */
  const seen = useRef<Set<string> | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (all.length === 0) return
    const ids = all.map(idOf)
    if (seen.current === null) {
      seen.current = new Set(ids)
      return
    }
    const arrived = ids.filter((id) => !seen.current?.has(id))
    seen.current = new Set(ids)
    if (arrived.length === 0) return

    setFresh(new Set(arrived))
    const timer = window.setTimeout(() => setFresh(new Set()), NEW_FOR_MS)
    return () => window.clearTimeout(timer)
  }, [all])

  const items = useMemo(
    () => (filter === 'urgent' ? all.filter((i) => i.urgent) : all),
    [all, filter],
  )

  const meta = (
    <span className="flex items-center gap-2">
      <SegmentedControl<Filter>
        options={[
          { value: 'all', label: 'ALL' },
          { value: 'urgent', label: 'URGENT' },
        ]}
        value={filter}
        onChange={setFilter}
      />
    </span>
  )

  return (
    <Panel
      title="Squawk"
      meta={meta}
      updatedAt={query.data?.updatedAt}
      stale={query.data?.stale}
      loading={query.isLoading}
      skeleton={<SquawkSkeleton />}
      error={query.isError && !query.data}
      onRetry={() => query.refetch()}
      className={className}
      bodyClassName="p-0"
      bare={bare}
    >
      {items.length === 0 ? (
        <EmptyState message="No urgent headlines right now." />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {items.map((item, i) => {
            const isNew = fresh.has(idOf(item))
            return (
            <motion.a
              key={idOf(item)}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(i * 0.015, 0.3), ease: 'easeOut' }}
              className={cn(
                'relative flex gap-3 px-4 py-2 transition-colors duration-100 hover:bg-bg-panel-raised',
                item.urgent && 'bg-down-dim',
                isNew && !item.urgent && 'bg-accent-dim',
              )}
            >
              {isNew && <span className="absolute left-0 top-0 h-full w-0.5 bg-accent" />}
              <span className="tnum shrink-0 pt-px text-mono-sm text-text-secondary">
                {timeLabel(item.ts)}
              </span>
              <span
                className={cn(
                  'min-w-0 flex-1 text-body',
                  item.urgent ? 'font-semibold uppercase text-down' : 'text-text-primary',
                )}
              >
                {item.title}
              </span>
              <span className="hidden shrink-0 pt-px text-mono-sm uppercase text-text-muted lg:block">
                {item.source}
              </span>
            </motion.a>
            )
          })}
        </div>
      )}
    </Panel>
  )
}
