import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { pausedOnError, useTicker } from '@/components/macro/hooks'
import { entrance } from '@/components/macro/utils'
import Skeleton from '@/components/macro/Skeleton'
import EmptyState from '@/components/macro/primitives/EmptyState'
import Bandeau from '@/components/trend/Bandeau'
import MatrixTable, { type Col } from '@/components/trend/MatrixTable'
import TrendDrawer from '@/components/trend/TrendDrawer'
import type { TrendRow } from '@/components/trend/shared'

function catScore(row: TrendRow, id: 'MACRO' | 'POS' | 'RISK' | 'FLOW'): number | null {
  return row.categories.find((c) => c.id === id)?.score ?? null
}

function sortRows(rows: TrendRow[], sort: Col, dir: 'asc' | 'desc'): TrendRow[] {
  const sign = dir === 'desc' ? -1 : 1
  const value = (r: TrendRow): number | null => {
    if (sort === 'overall' || sort === 'verdict') return r.overall
    if (sort === 'spark') return r.overall
    if (sort === 'momentum') return r.vel
    return catScore(r, sort)
  }
  return [...rows].sort((a, b) => {
    const va = value(a)
    const vb = value(b)
    if (va == null && vb == null) return 0
    if (va == null) return 1
    if (vb == null) return -1
    return sign * (va - vb)
  })
}

function DatePill({ asOf, stale }: { asOf: string; stale: boolean }) {
  // Read off the shared clock rather than Date.now() in render: the freshness
  // test compares against a moving cutoff, so it has to keep moving, and a
  // minute is ample resolution for a date.
  const now = useTicker(60_000)
  // Shown when the payload carries no date of its own.
  const today = new Date(now).toISOString().slice(0, 10)
  const cutoff = new Date(now - 3 * 86400_000).toISOString().slice(0, 10)
  const fresh = !stale && asOf >= cutoff
  return (
    <span className="ml-2 inline-flex items-center gap-1.5 text-[11px] text-text-secondary">
      <span className={fresh ? 'h-1.5 w-1.5 bg-up' : 'h-1.5 w-1.5 bg-warn'} />
      {asOf || today}
    </span>
  )
}

export default function Trend() {
  const [classFilter, setClassFilter] = useState<string | null>(null)
  const [sort, setSort] = useState<Col>('overall')
  const [dir, setDir] = useState<'asc' | 'desc'>('desc')
  const [drawers, setDrawers] = useState<string[]>([])

  const q = trpc.trend.matrix.useQuery(undefined, {
    refetchInterval: pausedOnError(6 * 60 * 60_000),
  })
  const data = q.data

  const onSort = (id: Col) => {
    if (sort === id) setDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    else {
      setSort(id)
      setDir('desc')
    }
  }

  const openAsset = (key: string) => {
    setDrawers((cur) => {
      if (cur.includes(key)) return cur.filter((k) => k !== key)
      return [...cur, key].slice(-3)
    })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawers((cur) => cur.slice(0, -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const filtered = useMemo(() => {
    const rows = data?.rows ?? []
    const vis = classFilter ? rows.filter((r) => r.klass === classFilter) : rows
    return sortRows(vis, sort, dir)
  }, [data, classFilter, sort, dir])

  const drawerRows = useMemo(
    () => drawers.map((k) => data?.rows.find((r) => r.key === k)).filter((r): r is TrendRow => r != null),
    [drawers, data],
  )

  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="flex items-baseline">
          <h1 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-text-muted">
            Intel
          </h1>
          {data && <DatePill asOf={data.asOf} stale={data.stale} />}
        </div>
        <p className="mt-1 max-w-3xl text-[12px] leading-5 text-text-disabled">
          For every tracked asset: a directional score between −100 and +100, its verdict, its
          dynamics, and the factors that carry it.
        </p>
      </div>

      {q.isLoading && !data ? (
        <Skeleton className="h-28 w-full" />
      ) : q.isError && !data ? (
        <div className="ui-card px-4 py-6 text-[12px] text-text-secondary">
          Matrix unavailable.{' '}
          <button type="button" className="text-accent hover:underline" onClick={() => q.refetch()}>
            Retry
          </button>
        </div>
      ) : data ? (
        <motion.div {...entrance(0)}>
          <Bandeau data={data} classFilter={classFilter} onClass={setClassFilter} onOpen={openAsset} />
        </motion.div>
      ) : null}

      <div className="flex items-start gap-3">
        <motion.div {...entrance(1)} className="min-w-0 flex-1">
          {q.isLoading && !data ? (
            <Skeleton className="h-96 w-full" />
          ) : filtered.length === 0 ? (
            <EmptyState message="No assets in this class." className="ui-card h-96" />
          ) : (
            <MatrixTable
              rows={filtered}
              sort={sort}
              dir={dir}
              onSort={onSort}
              openKeys={drawers}
              onOpen={openAsset}
            />
          )}
        </motion.div>
        {drawerRows.length > 0 && (
          <div className="flex shrink-0 gap-2">
            {drawerRows.map((r) => (
              <TrendDrawer key={r.key} row={r} onClose={() => openAsset(r.key)} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
