import { useMemo } from 'react'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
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

function DirectionRow({ row, index }: { row: Row; index: number }) {
  const bearish = row.short > row.long
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.06, ease: 'easeOut' }}
      className="flex items-center gap-3 border-b border-border/60 py-2 last:border-b-0"
    >
      <span className="w-16 shrink-0 text-label-sm font-semibold text-text-primary">{row.key}</span>
      <div className="min-w-0 flex-1">
        <SplitBar short={row.short} delay={index * 0.05} />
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
    </motion.div>
  )
}

function DirectionList({
  title,
  rows,
  sort,
  onSort,
  meta,
  ...panel
}: {
  title: string
  rows: Row[]
  sort: Sort
  onSort: (s: Sort) => void
  meta?: string
  updatedAt?: number
  stale?: boolean
  loading: boolean
  error: boolean
  onRetry: () => void
}) {
  const sorted = useMemo(
    () => [...rows].sort((a, b) => (sort === 'bearish' ? a.long - b.long : b.long - a.long)).slice(0, 8),
    [rows, sort],
  )

  return (
    <Panel
      title={title}
      meta={<Select options={SORTS} value={sort} onChange={onSort} width={132} />}
      skeleton={<ListSkeleton />}
      className="flex-1"
      {...panel}
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sorted.map((row, i) => (
          <DirectionRow key={row.key} row={row} index={i} />
        ))}
      </div>
      {meta && (
        <div className="mt-2 border-t border-border pt-2 text-mono-sm text-text-secondary">{meta}</div>
      )}
    </Panel>
  )
}

/** Positioning extremes across contracts and pairs, side by side. */
export default function DirectionOverview() {
  const [cotSort, setCotSort] = useLocalState<Sort>('macro:direction:cotSort', 'bearish')
  const [dmxSort, setDmxSort] = useLocalState<Sort>('macro:direction:dmxSort', 'bearish')
  const query = trpc.positioning.direction.useQuery(undefined, { refetchInterval: pausedOnError(30 * 60_000) })

  const shared = {
    updatedAt: query.data?.updatedAt,
    stale: query.data?.stale,
    loading: query.isLoading,
    error: query.isError && !query.data,
    onRetry: () => query.refetch(),
  }

  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full lg:min-h-[520px]">
      <GridCell index={0} span="col-span-12 lg:col-span-6" minH="min-h-[420px]">
        <DirectionList
          title="COT Overview"
          rows={query.data?.cot ?? []}
          sort={cotSort}
          onSort={setCotSort}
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
          meta="Composite of COT leg positioning and price momentum"
          {...shared}
        />
      </GridCell>
    </div>
  )
}
