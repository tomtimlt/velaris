import { useEffect, useMemo, useState } from 'react'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import SearchInput from '@/components/macro/primitives/SearchInput'
import StatCard from '@/components/macro/primitives/StatCard'
import EmptyState from '@/components/macro/primitives/EmptyState'
import TvEconomicMap from '@/components/macro/TvEconomicMap'
import LineChart from '@/components/macro/chart/LineChart'
import BarChart from '@/components/macro/chart/BarChart'
import { CHART } from '@/components/macro/chart/palette'
import { formatIndicator, monthLabel, unitLabel, type Unit } from '@/components/macro/chart/format'
import { pausedOnError, resolveCatalogueSelection, useDebounced, useLocalState } from '@/components/macro/hooks'

type Mode = 'bars' | 'line'
type Years = '5' | '10' | '25' | '0'

const YEAR_OPTIONS: { value: Years; label: string }[] = [
  { value: '5', label: '5Y' },
  { value: '10', label: '10Y' },
  { value: '25', label: '25Y' },
  { value: '0', label: 'All' },
]

function CardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-20 w-full" />
      ))}
    </div>
  )
}

/**
 * Economic indicator library backed by FRED, led by TradingView's economic
 * map. The map leads the page like Macro Pulse's overview; the page scrolls, and the
 * country KPIs, library and chart below still get one full content-pane
 * height on desktop (viewport minus command bar, ticker and padding) instead
 * of being squeezed into whatever the map leaves.
 */
export default function MacroData() {
  const [country, setCountry] = useLocalState('macro:data:country', 'US')
  const [selected, setSelected] = useLocalState('macro:data:indicator', 'us-cpi')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useLocalState<string | null>('macro:data:category', null)
  const [mode, setMode] = useLocalState<Mode>('macro:data:mode', 'line')
  const [years, setYears] = useLocalState<Years>('macro:data:years', '10')

  const debounced = useDebounced(search, 200)

  const catalogue = trpc.macroData.catalogue.useQuery({ country })
  const overview = trpc.macroData.overview.useQuery({ country }, { refetchInterval: pausedOnError(60 * 60_000) })
  const series = trpc.macroData.series.useQuery(
    { id: selected, years: Number(years) },
    { enabled: selected.length > 0, refetchInterval: pausedOnError(60 * 60_000) },
  )

  useEffect(() => {
    const ids = catalogue.data?.indicators.map((i) => i.id) ?? []
    const next = resolveCatalogueSelection(selected, ids, catalogue.data?.overview ?? [])
    if (next !== selected) setSelected(next)
  }, [catalogue.data, selected, setSelected])

  const indicators = catalogue.data?.indicators ?? []
  const categories = catalogue.data?.categories ?? []

  const filtered = useMemo(() => {
    const q = debounced.trim().toLowerCase()
    return (catalogue.data?.indicators ?? []).filter(
      (i) =>
        (!category || i.category === category) &&
        (!q || i.label.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)),
    )
  }, [catalogue.data, category, debounced])

  const points = series.data?.points ?? []
  const digits = series.data?.digits ?? 1
  const unit = series.data?.unit as Unit | undefined

  const countrySelect = (
    <Select
      options={(catalogue.data?.countries ?? [{ code: 'US', label: 'United States' }]).map((c) => ({
        value: c.code,
        label: c.label,
      }))}
      value={country}
      onChange={(c) => {
        setCountry(c)
        setCategory(null)
        // Drop the previous country's series immediately so the chart cannot
        // keep showing e.g. US CPI while the Euro Area catalogue is in flight.
        setSelected('')
      }}
      width={148}
      ghost
    />
  )

  return (
    <div className="flex flex-col gap-3">
      {/* Global economic map — same slot as Macro Pulse's market overview */}
      <GridCell index={0} minH="min-h-0">
        <TvEconomicMap className="h-[420px] max-h-[420px] min-h-[420px] overflow-hidden lg:h-[600px] lg:max-h-[600px] lg:min-h-[600px]" />
      </GridCell>

      <div className="grid grid-cols-12 gap-3 lg:h-[calc(100dvh-163px)] lg:min-h-[760px] lg:grid-rows-[auto_1fr]">
        {/* KPI strip */}
        <GridCell index={1} span="col-span-12" minH="min-h-0">
          <Panel
            title="Economy Overview"
            meta={countrySelect}
            updatedAt={overview.data?.updatedAt}
            stale={overview.data?.stale}
            loading={overview.isLoading}
            skeleton={<CardsSkeleton />}
            error={overview.isError && !overview.data}
            onRetry={() => overview.refetch()}
            bare
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {(overview.data?.cards ?? []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelected(c.id)}
                  className={cn(
                    'text-left transition-colors duration-100 hover:bg-bg-panel-raised',
                    c.id === selected && 'outline outline-1 outline-accent',
                  )}
                >
                  <StatCard
                    bare
                    label={c.label}
                    value={formatIndicator(c.value, c.unit as Unit, c.digits)}
                    caption={`Latest · ${c.date}`}
                    trailing={
                      <span
                        className={cn(
                          'tnum shrink-0 px-1 text-value-sm',
                          c.change > 0 ? 'text-up' : c.change < 0 ? 'text-down' : 'text-text-secondary',
                        )}
                      >
                        {c.change > 0 ? '+' : ''}
                        {formatIndicator(c.change, c.unit as Unit, c.digits)}
                      </span>
                    }
                  />
                </button>
              ))}
            </div>
          </Panel>
        </GridCell>

        {/* Library */}
        <GridCell index={2} span="col-span-12 lg:col-span-3" minH="min-h-[360px]">
          <Panel title="Library" className="flex-1" bodyClassName="gap-2" bare>
            <SearchInput value={search} onChange={setSearch} placeholder="Search indicators" />
            <div className="min-h-0 flex-1 overflow-y-auto">
              <button
                type="button"
                onClick={() => setCategory(null)}
                className={cn(
                  'flex h-8 w-full items-center justify-between px-2 text-label-sm transition-colors duration-100',
                  category === null
                    ? 'bg-accent-dim text-text-primary'
                    : 'text-text-secondary hover:bg-bg-panel-raised hover:text-text-primary',
                )}
              >
                <span>All indicators</span>
                <span className="tnum text-mono-sm">{indicators.length}</span>
              </button>
              {categories.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setCategory(c.name === category ? null : c.name)}
                  className={cn(
                    'flex h-8 w-full items-center justify-between px-2 text-label-sm transition-colors duration-100',
                    category === c.name
                      ? 'bg-accent-dim text-text-primary'
                      : 'text-text-secondary hover:bg-bg-panel-raised hover:text-text-primary',
                  )}
                >
                  <span className="truncate">{c.name}</span>
                  <span className="tnum text-mono-sm">{c.count}</span>
                </button>
              ))}

              <div className="mt-2 pt-2">
                {filtered.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() => setSelected(i.id)}
                    className={cn(
                      'flex h-8 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-body transition-colors duration-100',
                      i.id === selected
                        ? 'bg-accent-dim text-text-primary'
                        : 'text-text-secondary hover:bg-bg-panel-raised hover:text-text-primary',
                    )}
                  >
                    <span className="truncate">{i.label}</span>
                    <span className="shrink-0 text-mono-sm text-text-muted">
                      {unitLabel(i.unit as Unit)}
                    </span>
                  </button>
                ))}
                {filtered.length === 0 && (
                  <div className="px-2 py-3 text-body text-text-secondary">No matching indicator.</div>
                )}
              </div>
            </div>
          </Panel>
        </GridCell>

        {/* Indicator chart */}
        <GridCell index={3} span="col-span-12 lg:col-span-9" minH="min-h-[360px]">
          <Panel
            title={series.data?.label ?? 'Indicator'}
            meta={
              <span className="flex items-center gap-2">
                <SegmentedControl<Mode>
                  options={[
                    { value: 'bars', label: 'BARS' },
                    { value: 'line', label: 'LINE' },
                  ]}
                  value={mode}
                  onChange={setMode}
                />
                <Select options={YEAR_OPTIONS} value={years} onChange={setYears} width={76} ghost />
              </span>
            }
            updatedAt={series.data?.updatedAt}
            stale={series.data?.stale}
            loading={!selected || series.isPending}
            skeleton={<Skeleton className="h-full w-full" />}
            error={series.isError && !series.data}
            onRetry={() => series.refetch()}
            className="flex-1"
            bare
          >
            {points.length === 0 ? (
              <EmptyState message="No observations for this indicator." />
            ) : mode === 'line' ? (
              <LineChart
                series={[
                  {
                    key: unit ? unitLabel(unit) : 'Value',
                    color: CHART.accent,
                    values: points.map((p) => p.value),
                    area: true,
                  },
                ]}
                xLabels={points.map((p) => monthLabel(p.date))}
                yFormat={(v) => (unit ? formatIndicator(v, unit, digits) : v.toFixed(digits))}
                valueFormat={(v) => (unit ? formatIndicator(v, unit, digits) : v.toFixed(digits))}
                tooltipTitle={(i) => points[i]?.date ?? ''}
                className="min-h-[240px]"
              />
            ) : (
              <BarChart
                data={points.map((p) => ({ label: monthLabel(p.date), value: p.value }))}
                format={(v) => (unit ? formatIndicator(v, unit, digits) : v.toFixed(digits))}
                maxLabels={10}
                className="min-h-[240px]"
              />
            )}
            {series.data && (
              <div className="mt-2 shrink-0 pt-2 text-mono-sm text-text-secondary">
                FRED series {series.data.fredSeries} · {points.length} observations
              </div>
            )}
          </Panel>
        </GridCell>
      </div>
    </div>
  )
}
