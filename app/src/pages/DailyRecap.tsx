import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronRight } from 'lucide-react'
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
  { value: 'europe', label: 'Europe' },
  { value: 'us', label: 'US' },
]

const SESSION_META: Record<string, { dot: string; stripe: string }> = {
  asia: { dot: 'bg-warn', stripe: 'border-l-warn' },
  europe: { dot: 'bg-accent', stripe: 'border-l-accent' },
  us: { dot: 'bg-info', stripe: 'border-l-info' },
}

const dayFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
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
  url: string
  ts: string
  count: number
  tags: { id: string; label: string }[]
  items: { title: string; url: string; ts: string; source: string; urgent: boolean }[]
}

function RecapCard({
  r,
  index,
  open,
  onToggle,
}: {
  r: Recap
  index: number
  open: boolean
  onToggle: () => void
}) {
  const meta = SESSION_META[r.session] ?? SESSION_META.europe
  return (
    <motion.article
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: Math.min(index * 0.04, 0.3), ease: 'easeOut' }}
      className={cn(
        'ui-card border-l-2 transition-colors duration-150 hover:bg-bg-panel-raised',
        meta.stripe,
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full flex-col gap-2 px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2">
          <motion.span
            animate={{ rotate: open ? 90 : 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="flex text-text-muted"
          >
            <ChevronRight size={13} strokeWidth={2} />
          </motion.span>
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', meta.dot)} />
          <span className="truncate text-section-label uppercase text-text-secondary">
            {r.label}
          </span>
          <span className="tnum ml-auto shrink-0 text-mono-sm text-text-muted">
            {fmtDay(r.date)}
          </span>
        </span>

        <span className="text-body-strong leading-[19px] text-text-primary">{r.headline}</span>

        <span className="flex flex-wrap items-center gap-1">
          {r.tags.map((t) => (
            <Tag key={t.id}>{t.label}</Tag>
          ))}
          <span className="tnum ml-auto text-label-sm text-text-muted">
            {r.count} headlines
          </span>
        </span>
      </button>

      {open && (
        <ul className="flex flex-col border-t border-border">
          {r.items.map((i) => (
            <li
              key={`${i.ts}-${i.title.slice(0, 30)}`}
              className="flex items-baseline gap-3 border-b border-border/60 px-4 py-2 last:border-b-0"
            >
              <span className="tnum shrink-0 text-label-sm text-text-muted">
                {timeFmt.format(new Date(i.ts))}
              </span>
              <span className="min-w-0 flex-1 text-body text-text-secondary">{i.title}</span>
              <a
                href={i.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex shrink-0 items-center gap-1 text-label-sm uppercase text-text-secondary transition-colors duration-100 hover:text-accent"
              >
                Read
                <ArrowUpRight size={11} strokeWidth={1.5} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </motion.article>
  )
}

export default function DailyRecap() {
  const [session, setSession] = useState<Session>('all')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string[]>([])
  const debounced = useDebounced(search, 250)

  const query = trpc.research.dailyRecap.useQuery(undefined, {
    refetchInterval: pausedOnError(10 * 60_000),
  })
  const data = query.data

  const recaps = useMemo(() => {
    const all = (data?.recaps ?? []) as Recap[]
    const needle = debounced.trim().toLowerCase()
    return all.filter((r) => {
      if (session !== 'all' && r.session !== session) return false
      if (!needle) return true
      return (
        r.headline.toLowerCase().includes(needle) ||
        r.items.some((i) => i.title.toLowerCase().includes(needle))
      )
    })
  }, [data, session, debounced])

  const toggle = (id: string) =>
    setOpen((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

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
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full" />
              ))}
            </div>
          }
          meta={<Select options={SESSIONS} value={session} onChange={setSession} width={140} />}
        >
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search this session"
            className="mb-3 shrink-0"
          />

          {data && recaps.length === 0 ? (
            <EmptyState message="No session matches these filters" />
          ) : (
            <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 items-start gap-2 overflow-y-auto lg:grid-cols-2">
              {recaps.map((r, i) => (
                <RecapCard
                  key={r.id}
                  r={r}
                  index={i}
                  open={open.includes(r.id)}
                  onToggle={() => toggle(r.id)}
                />
              ))}
            </div>
          )}

          <p className="shrink-0 pt-3 text-label-sm leading-[16px] text-text-muted">
            Sessions are built from the newswire feeds, which retain roughly two
            days — older sessions drop off as the sources age them out.
          </p>
        </Panel>
      </GridCell>
    </div>
  )
}
