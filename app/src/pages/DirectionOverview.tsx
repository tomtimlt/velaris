import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { pausedOnError, setPreference, useLocalState } from '@/components/macro/hooks'
import { motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import SearchInput from '@/components/macro/primitives/SearchInput'
import { SplitBar } from '@/components/macro/primitives/Bars'
import { DualSparkline } from '@/components/macro/chart/Sparkline'

type Sort = 'bearish' | 'bullish'

type Row = {
  key: string
  long: number
  short: number
  history: number[]
}

const SORTS: { value: Sort; label: string }[] = [
  { value: 'bearish', label: 'Most bearish' },
  { value: 'bullish', label: 'Most bullish' },
]

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  )
}

function DirectionRow({
  row,
  index,
  onOpen,
}: {
  row: Row
  index: number
  onOpen: (key: string) => void
}) {
  const bearish = row.short > row.long
  return (
    <motion.button
      type="button"
      onClick={() => onOpen(row.key)}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.03, 0.3), ease: 'easeOut' }}
      className="flex w-full items-center gap-3 py-2 text-left transition-colors duration-100 hover:bg-bg-panel-raised"
    >
      <span className="w-16 shrink-0 text-label-sm font-semibold text-text-primary">{row.key}</span>
      <div className="min-w-0 flex-1">
        <SplitBar short={row.short} delay={index * 0.03} />
      </div>
      <span
        className={cn('tnum w-12 shrink-0 text-right text-value-sm', bearish ? 'text-down' : 'text-up')}
      >
        {(bearish ? row.short : row.long).toFixed(0)}%
      </span>
      <div className="hidden w-28 shrink-0 sm:block">
        <DualSparkline
          up={row.history}
          down={row.history.map((v) => 100 - v)}
          className="h-8"
        />
      </div>
    </motion.button>
  )
}

function DirectionList({
  title,
  rows,
  sort,
  onSort,
  onOpen,
  search,
  onSearch,
  meta,
  ...panel
}: {
  title: string
  rows: Row[]
  sort: Sort
  onSort: (s: Sort) => void
  onOpen: (key: string) => void
  search: string
  onSearch: (s: string) => void
  meta?: string
  updatedAt?: number
  stale?: boolean
  loading: boolean
  error: boolean
  onRetry: () => void
}) {
  const sorted = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const filtered = needle
      ? rows.filter((r) => r.key.toLowerCase().includes(needle))
      : rows
    return [...filtered].sort((a, b) => (sort === 'bearish' ? a.long - b.long : b.long - a.long))
  }, [rows, sort, search])

  return (
    <Panel
      title={title}
      meta={<Select options={SORTS} value={sort} onChange={onSort} width={132} ghost />}
      skeleton={<ListSkeleton />}
      className="flex-1"
      bare
      {...panel}
    >
      <SearchInput
        value={search}
        onChange={onSearch}
        placeholder="Search pairs"
        className="mb-2 shrink-0"
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sorted.map((row, i) => (
          <DirectionRow key={row.key} row={row} index={i} onOpen={onOpen} />
        ))}
      </div>
      {meta && <div className="mt-2 text-mono-sm text-text-secondary">{meta}</div>}
    </Panel>
  )
}

/** Positioning extremes across contracts and pairs, side by side. */
export default function DirectionOverview() {
  const navigate = useNavigate()
  const [cotSort, setCotSort] = useLocalState<Sort>('macro:direction:cotSort', 'bearish')
  const [dmxSort, setDmxSort] = useLocalState<Sort>('macro:direction:dmxSort', 'bearish')
  const [cotSearch, setCotSearch] = useState('')
  const [dmxSearch, setDmxSearch] = useState('')
  const query = trpc.positioning.direction.useQuery(undefined, { refetchInterval: pausedOnError(15 * 60_000) })

  const shared = {
    updatedAt: query.data?.updatedAt,
    stale: query.data?.stale,
    loading: query.isLoading,
    error: query.isError && !query.data,
    onRetry: () => query.refetch(),
  }

  const dmxMeta =
    query.data?.dmxSource === 'cot-momentum'
      ? 'Composite of COT leg positioning and price momentum'
      : 'MyFXBook community retail positioning'

  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full lg:min-h-[520px]">
      <GridCell index={0} span="col-span-12 lg:col-span-6" minH="min-h-[420px]">
        <DirectionList
          title="COT Overview"
          rows={query.data?.cot ?? []}
          sort={cotSort}
          onSort={setCotSort}
          search={cotSearch}
          onSearch={setCotSearch}
          onOpen={(key) => {
            setPreference('macro:cot:contract', key)
            navigate('/cot')
          }}
          meta="CFTC non-commercial futures positioning, weekly"
          {...shared}
        />
      </GridCell>
      <GridCell index={1} span="col-span-12 lg:col-span-6" minH="min-h-[420px]">
        <DirectionList
          title="DMX Overview"
          rows={query.data?.dmx ?? []}
          sort={dmxSort}
          onSort={setDmxSort}
          search={dmxSearch}
          onSearch={setDmxSearch}
          onOpen={(key) => {
            setPreference('macro:dmx:pair', key)
            navigate('/dmx')
          }}
          meta={dmxMeta}
          {...shared}
        />
      </GridCell>
    </div>
  )
}
