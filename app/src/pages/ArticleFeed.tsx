import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { pausedOnError, useDebounced, useLocalState } from '@/components/macro/hooks'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import SearchInput from '@/components/macro/primitives/SearchInput'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import Tag from '@/components/macro/primitives/Tag'
import EmptyState from '@/components/macro/primitives/EmptyState'
import { cn } from '@/lib/utils'

type Horizon = 'all' | 'daily' | 'weekly' | 'banks'

const HORIZONS: { value: Horizon; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'banks', label: 'Banks' },
]

type Scope = 'all' | 'urgent'

const SCOPES: { value: Scope; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'urgent', label: 'Urgent' },
]

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const fmtTime = (iso: string) => timeFmt.format(new Date(iso))

type Article = {
  id: string
  title: string
  url: string
  ts: string
  source: string
  urgent: boolean
  tags: { id: string; label: string }[]
}

function ArticleRow({ a, index }: { a: Article; index: number }) {
  return (
    <motion.a
      href={a.url}
      target="_blank"
      rel="noopener noreferrer"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.012, 0.25), ease: 'easeOut' }}
      className={cn(
        'group relative flex gap-3 px-4 py-2.5 transition-colors duration-100 hover:bg-bg-panel-raised',
        a.urgent && 'bg-down-dim',
      )}
    >
      {a.urgent && <span className="absolute left-0 top-0 h-full w-0.5 bg-down" />}

      <span className="tnum w-24 shrink-0 pt-px text-mono-sm text-text-muted">
        {fmtTime(a.ts)}
      </span>

      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-body leading-[19px]',
            a.urgent ? 'font-semibold text-down' : 'text-text-primary',
          )}
        >
          {a.title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1">
          <span className="mr-1 text-mono-sm uppercase text-text-muted">{a.source}</span>
          {a.tags.map((t) => (
            <Tag key={t.id}>{t.label}</Tag>
          ))}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-1 pt-px text-label-sm uppercase text-text-muted opacity-0 transition-opacity duration-100 group-hover:opacity-100">
        Open
        <ArrowUpRight size={11} strokeWidth={2} />
      </span>
    </motion.a>
  )
}

export default function ArticleFeed() {
  const [tag, setTag] = useLocalState('macro:research:tag', '')
  const [horizon, setHorizon] = useLocalState<Horizon>('macro:research:horizon', 'all')
  const [scope, setScope] = useState<Scope>('all')
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search, 250)

  const query = trpc.research.articles.useQuery(
    { tag, search: debounced, urgentOnly: scope === 'urgent', horizon, limit: 120 },
    { refetchInterval: pausedOnError(5 * 60_000) },
  )

  const data = query.data
  const tagOptions = [
    { value: '', label: 'All instruments' },
    ...(data?.tags ?? []).map((t) => ({ value: t.id, label: t.label })),
  ]

  return (
    <div className="grid grid-cols-12 gap-3">
      <GridCell index={0} span="col-span-12" minH="min-h-[560px]">
        <Panel
          title="Articles"
          className="flex-1"
          updatedAt={data?.updatedAt}
          stale={data?.stale}
          loading={query.isLoading}
          error={query.isError && !data}
          onRetry={() => query.refetch()}
          skeleton={
            <div className="flex flex-col gap-1.5">
              {Array.from({ length: 12 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          }
          bodyClassName="p-0"
          bare
          meta={
            <span className="flex items-center gap-2">
              <SegmentedControl<Horizon> options={HORIZONS} value={horizon} onChange={setHorizon} />
              <SegmentedControl<Scope> options={SCOPES} value={scope} onChange={setScope} />
              <Select options={tagOptions} value={tag} onChange={setTag} width={150} ghost />
            </span>
          }
        >
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0 p-3 pb-2">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search headlines"
              />
            </div>

            {data && data.articles.length === 0 ? (
              <EmptyState message="No headline matches these filters" />
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto">
                {(data?.articles ?? []).map((a, i) => (
                  <ArticleRow key={a.id} a={a} index={i} />
                ))}
              </div>
            )}
          </div>
        </Panel>
      </GridCell>
    </div>
  )
}
