import { useEffect, useMemo, useState } from 'react'
import { Layers } from 'lucide-react'
import { motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { entrance } from '@/components/macro/utils'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import CrowdingPulse from '@/components/cot/CrowdingPulse'
import CrowdingChart from '@/components/cot/CrowdingChart'
import PositioningTable, { type SortKey } from '@/components/cot/PositioningTable'
import CotDrawer from '@/components/cot/CotDrawer'
import {
  CLASS_LABEL,
  CLASS_ORDER,
  type CotClass,
  type CotTableRow,
  type CotYears,
} from '@/components/cot/shared'

const YEAR_OPTS: { value: string; label: string }[] = [
  { value: '1', label: '1Y' },
  { value: '2', label: '2Y' },
  { value: '3', label: '3Y' },
  { value: '5', label: '5Y' },
]

const ALL_CLASSES = [...CLASS_ORDER]

function sortRows(rows: CotTableRow[], key: SortKey, dir: 'asc' | 'desc'): CotTableRow[] {
  const copy = rows.slice()
  copy.sort((a, b) => {
    const va = a[key]
    const vb = b[key]
    let cmp = 0
    if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb
    else cmp = String(va).localeCompare(String(vb))
    return dir === 'asc' ? cmp : -cmp
  })
  return copy
}

export default function Cot() {
  const [years, setYears] = useLocalState<CotYears>('macro:cot:years', 5)
  const [classes, setClasses] = useLocalState<CotClass[]>('macro:cot:classes', ALL_CLASSES)
  const [focus, setFocus] = useLocalState<string | null>('macro:cot:open', null)
  const [expanded, setExpanded] = useState<string | null>('forex')
  const [sortKey, setSortKey] = useState<SortKey>('key')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [drawers, setDrawers] = useState<string[]>([])

  const query = trpc.positioning.cotOverview.useQuery({ years }, { refetchInterval: pausedOnError(6 * 60 * 60_000) })
  const data = query.data

  const activeClasses = classes.length === 0 ? ALL_CLASSES : classes

  const pulseRows = useMemo(
    () => (data?.classes ?? []).filter((c) => activeClasses.includes(c.klass as CotClass)),
    [data, activeClasses],
  )

  const expandedPulse = pulseRows.find((c) => c.klass === expanded) ?? pulseRows[0] ?? null

  const tableRows = useMemo(() => {
    const rows = (data?.rows ?? []).filter((r) => activeClasses.includes(r.klass as CotClass))
    return sortRows(rows, sortKey, sortDir)
  }, [data, activeClasses, sortKey, sortDir])

  const openAsset = (key: string) => {
    setFocus(null)
    setDrawers((cur) => {
      const next = cur.filter((k) => k !== key)
      next.push(key)
      return next.slice(-3)
    })
  }
  const closeAsset = (key: string) => {
    if (focus === key) setFocus(null)
    setDrawers((cur) => cur.filter((k) => k !== key))
  }

  const drawerKeys = useMemo(() => {
    const keys = drawers.slice()
    if (focus && data?.rows.some((r) => r.key === focus) && !keys.includes(focus)) {
      keys.push(focus)
      return keys.slice(-3)
    }
    return keys
  }, [drawers, focus, data])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocus(null)
        setDrawers((cur) => cur.slice(0, -1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setFocus])

  const toggleClass = (klass: CotClass) => {
    setClasses((cur) => {
      const has = cur.includes(klass)
      if (has) {
        const next = cur.filter((k) => k !== klass)
        return next.length === 0 ? cur : next
      }
      return CLASS_ORDER.filter((k) => k === klass || cur.includes(k))
    })
  }

  const handleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir(key === 'key' || key === 'klass' ? 'asc' : 'desc')
    }
  }

  const drawerRows = drawerKeys
    .map((k) => data?.rows.find((r) => r.key === k))
    .filter((r): r is NonNullable<typeof r> => r != null)

  const reportDate = data?.reportDate ?? ''
  const dateLabel = reportDate
    ? new Date(`${reportDate}T12:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'

  const showClass = activeClasses.length > 1

  return (
    <div className="flex flex-col gap-3 xl:h-full xl:min-h-0">
      <motion.div
        {...entrance(0)}
        className="ui-card flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2"
      >
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              title="Asset classes"
              className="relative flex h-7 items-center gap-1.5 rounded-md border border-border px-2 text-text-secondary transition-colors duration-150 hover:text-text-primary"
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-accent-solid px-0.5 text-[9px] font-bold text-white">
                {activeClasses.length}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-48 rounded-xl border-border bg-bg-panel p-1"
          >
            {CLASS_ORDER.map((klass) => {
              const on = activeClasses.includes(klass)
              return (
                <button
                  key={klass}
                  type="button"
                  onClick={() => toggleClass(klass)}
                  className={cn(
                    'flex w-full items-center gap-2 px-2 py-1.5 text-left text-mono-sm uppercase transition-colors duration-100',
                    on ? 'text-text-primary' : 'text-text-disabled',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-3.5 w-3.5 items-center justify-center rounded-sm border',
                      on ? 'border-accent bg-accent-solid' : 'border-border-strong',
                    )}
                  >
                    {on && <span className="h-1.5 w-1.5 bg-white" />}
                  </span>
                  {CLASS_LABEL[klass]}
                </button>
              )
            })}
          </PopoverContent>
        </Popover>

        <SegmentedControl
          options={YEAR_OPTS}
          value={String(years)}
          onChange={(v) => setYears(Number(v) as CotYears)}
        />

        <span className="tnum ml-auto text-mono-sm text-text-secondary" title="CFTC report date (positions as of the prior Tuesday)">
          Report {dateLabel}
        </span>
      </motion.div>

      <div className="grid grid-cols-12 gap-3 xl:h-[240px] xl:shrink-0">
        <GridCell index={1} span="col-span-12 xl:col-span-5" minH="min-h-[200px]">
          <Panel
            title="Crowding pulse"
            className="flex-1"
            bodyClassName="p-0"
            updatedAt={data?.updatedAt}
            stale={data?.stale}
            loading={query.isLoading && !data}
            skeleton={
              <div className="flex flex-col gap-1.5 p-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            }
            error={query.isError && !data}
            onRetry={() => query.refetch()}
          >
            <CrowdingPulse
              classes={pulseRows}
              expanded={expandedPulse?.klass ?? null}
              onExpand={setExpanded}
            />
          </Panel>
        </GridCell>
        <GridCell index={2} span="col-span-12 xl:col-span-7" minH="min-h-[200px]">
          <Panel
            title="Crowding history"
            className="flex-1"
            bodyClassName="p-2"
            meta={
              expandedPulse ? (
                <span className="text-mono-sm text-text-secondary">{expandedPulse.label}</span>
              ) : null
            }
            loading={query.isLoading && !data}
            skeleton={<Skeleton className="h-full min-h-[160px] w-full" />}
            error={query.isError && !data}
            onRetry={() => query.refetch()}
          >
            <CrowdingChart pulse={expandedPulse} />
          </Panel>
        </GridCell>
      </div>

      <motion.div {...entrance(3)} className="flex min-h-[320px] min-w-0 flex-1 flex-col xl:min-h-0">
        <Panel
          title="Positioning"
          className="flex-1"
          bodyClassName="p-0"
          meta={<span className="text-mono-sm text-text-disabled">{tableRows.length} contracts</span>}
          loading={query.isLoading && !data}
          skeleton={
            <div className="flex flex-col gap-1.5 p-3">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="h-7 w-full" />
              ))}
            </div>
          }
          error={query.isError && !data}
          onRetry={() => query.refetch()}
        >
          <PositioningTable
            rows={tableRows}
            showClass={showClass}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={handleSort}
            hoverKey={hoverKey}
            onHover={setHoverKey}
            onOpen={openAsset}
            activeKeys={drawerKeys}
          />
        </Panel>
      </motion.div>

      {drawerRows.length > 0 && (
        <div className="fixed bottom-0 right-0 top-[80px] z-40 flex shadow-[-8px_0_24px_rgba(0,0,0,0.5)]">
          {drawerRows.map((row) => (
            <CotDrawer
              key={row.key}
              row={row}
              reportDate={reportDate}
              onClose={() => closeAsset(row.key)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
