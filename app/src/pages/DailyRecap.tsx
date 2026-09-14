import { useMemo, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { pausedOnError, useDebounced } from '@/components/macro/hooks'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import SearchInput from '@/components/macro/primitives/SearchInput'
import Tag from '@/components/macro/primitives/Tag'
import EmptyState from '@/components/macro/primitives/EmptyState'
import { cn } from '@/lib/utils'

type Session = 'all' | 'asia' | 'europe' | 'us'

const SESSIONS: { value: Session; label: string }[] = [
  { value: 'all', label: 'All sessions' },
  { value: 'asia', label: 'Asia' },
  { value: 'europe', label: 'London' },
  { value: 'us', label: 'NYC' },
]

const SESSION_META: Record<string, { dot: string; stripe: string }> = {
  asia: { dot: 'bg-warn', stripe: 'border-l-warn' },
  europe: { dot: 'bg-accent', stripe: 'border-l-accent' },
  us: { dot: 'bg-info', stripe: 'border-l-info' },
}

const SESSION_ORDER: Record<string, number> = { asia: 0, europe: 1, us: 2 }

const dayFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'short',
})

function fmtDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return dayFmt.format(new Date(Date.UTC(y, m - 1, d)))
}

type Recap = {
  id: string
  date: string
  session: string
  label: string
  headline: string
  brief: string
  url: string
  ts: string
  count: number
  tags: { id: string; label: string }[]
  items: { title: string; url: string; ts: string; source: string; urgent: boolean }[]
}

function SessionCase({ r }: { r: Recap }) {
  const meta = SESSION_META[r.session] ?? SESSION_META.europe
  const links = r.items.filter((i) => i.urgent).slice(0, 3)
  const shown = links.length > 0 ? links : r.items.slice(0, 3)
  return (
    <article className={cn('bg-bg-input/40 border-l-2 px-4 py-3', meta.stripe)}>
      <div className="flex items-center gap-2">
        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', meta.dot)} />
        <span className="text-section-label uppercase text-text-secondary">{r.label}</span>
        <span className="tnum ml-auto text-label-sm text-text-muted">{r.count} headlines</span>
      </div>
      <p className="mt-2 text-body leading-[19px] text-text-primary">{r.brief || r.headline}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {r.tags.map((t) => (
          <Tag key={t.id}>{t.label}</Tag>
        ))}
      </div>
      <ul className="mt-2 flex flex-col gap-1">
        {shown.map((i) => (
          <li key={`${i.ts}-${i.title.slice(0, 30)}`}>
            <a
              href={i.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-baseline gap-2 text-body text-text-secondary transition-colors duration-100 hover:text-accent"
            >
              <span className="min-w-0 flex-1 truncate">{i.title}</span>
              <span className="flex shrink-0 items-center gap-1 text-label-sm uppercase text-text-muted">
                {i.source}
                <ArrowUpRight size={11} strokeWidth={1.5} />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </article>
  )
}

export default function DailyRecap() {
  const [session, setSession] = useState<Session>('all')
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search, 250)

  const query = trpc.research.dailyRecap.useQuery(undefined, {
    refetchInterval: pausedOnError(10 * 60_000),
  })
  const data = query.data

  const days = useMemo(() => {
    const all = (data?.recaps ?? []) as Recap[]
    const needle = debounced.trim().toLowerCase()
    const filtered = all.filter((r) => {
      if (session !== 'all' && r.session !== session) return false
      if (!needle) return true
      return (
        r.headline.toLowerCase().includes(needle) ||
        (r.brief ?? '').toLowerCase().includes(needle) ||
        r.items.some((i) => i.title.toLowerCase().includes(needle))
      )
    })
    const map = new Map<string, Recap[]>()
    for (const r of filtered) {
      const list = map.get(r.date) ?? []
      list.push(r)
      map.set(r.date, list)
    }
    return [...map.entries()].map(([date, recaps]) => ({
      date,
      recaps: [...recaps].sort(
        (a, b) => (SESSION_ORDER[a.session] ?? 9) - (SESSION_ORDER[b.session] ?? 9),
      ),
    }))
  }, [data, session, debounced])

  return (
    <div className="grid grid-cols-12 gap-3">
      <GridCell index={0} span="col-span-12" minH="min-h-[560px]">
        <Panel
          title="Daily Brief"
          className="flex-1"
          updatedAt={data?.updatedAt}
          stale={data?.stale}
          loading={query.isLoading}
          error={query.isError && !data}
          onRetry={() => query.refetch()}
          skeleton={
            <div className="flex flex-col gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full" />
              ))}
            </div>
          }
          meta={<Select options={SESSIONS} value={session} onChange={setSession} width={140} ghost />}
          bare
        >
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search this brief"
            className="mb-3 shrink-0"
          />

          {data && days.length === 0 ? (
            <EmptyState message="No session matches these filters" />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
              {days.map((day, di) => (
                <motion.section
                  key={day.date}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: Math.min(di * 0.04, 0.3), ease: 'easeOut' }}
                  className="flex flex-col gap-2"
                >
                  <h3 className="px-1 text-section-label uppercase text-text-secondary">
                    {fmtDay(day.date)}
                  </h3>
                  {day.recaps.map((r) => (
                    <SessionCase key={r.id} r={r} />
                  ))}
                </motion.section>
              ))}
            </div>
          )}

          <p className="shrink-0 pt-3 text-label-sm leading-[16px] text-text-muted">
            Each box is a session brief assembled from the newswire, with links to
            the headlines that moved it. Feeds keep roughly two days.
          </p>
        </Panel>
      </GridCell>
    </div>
  )
}
