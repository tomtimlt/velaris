import { useMemo, useState } from 'react'
import { trpc } from '@/providers/trpc'
import Panel from '../Panel'
import Skeleton from '../Skeleton'
import { formatSigned } from '../utils'
import LineChart, { type ChartSeries } from '../chart/LineChart'
import LegendRail from '../chart/LegendRail'
import { seriesColor } from '../chart/palette'
import { dateLabel, timeLabel } from '../chart/format'
import MultiSelect from '../primitives/MultiSelect'
import Select from '../primitives/Select'
import { pausedOnError, useLocalState } from '../hooks'

type AssetClass = 'forex' | 'equities' | 'commodities' | 'crypto' | 'companies'
type Range = '24H' | '7D' | '30D' | '90D' | '1Y'

const RANGES: Range[] = ['24H', '7D', '30D', '90D', '1Y']

function VolatilitySkeleton() {
  return (
    <div className="flex h-full gap-2">
      <Skeleton className="min-h-[180px] flex-1" />
      <div className="hidden w-[148px] flex-col gap-1.5 lg:flex">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-7 w-full" />
        ))}
      </div>
    </div>
  )
}

export interface VolatilityPanelProps {
  title: string
  klass: AssetClass
  /** Noun for the asset multi-select trigger. */
  noun?: string
  defaultRange?: Range
  /** First-load selection; `null` means every series. */
  defaultKeys?: string[]
  className?: string
}

/**
 * Percentage-change chart for one asset class, with an asset multi-select and
 * a range select. Used four times on Asset Overview and once on Macro Overview.
 */
export default function VolatilityPanel({
  title,
  klass,
  noun = 'ASSETS',
  defaultRange = '24H',
  defaultKeys,
  className,
}: VolatilityPanelProps) {
  // Keyed by class so each panel keeps its own range and selection.
  const [range, setRange] = useLocalState<Range>(`macro:assets:${klass}:range:v2`, defaultRange)
  const [selected, setSelected] = useLocalState<string[] | null>(
    `macro:assets:${klass}:selected`,
    null,
  )
  const [focus, setFocus] = useState<string | null>(null)
  /** Series shown alone in the chart. Set by clicking a legend row. */
  const [isolated, setIsolated] = useState<string | null>(null)

  const query = trpc.assets.overview.useQuery(
    { klass, range },
    // The 24h view is a live intraday chart; longer windows barely move.
    // Both intervals match the server's cache TTL — polling faster only
    // re-reads the same cached response.
    {
      refetchInterval: pausedOnError(range === '24H' ? 3 * 60_000 : 10 * 60_000),
      // The server already retries per symbol internally; stacking React
      // Query's default 3 retries on top turned one slow upstream (Yahoo
      // rate-limited) into a ~40s wait before the error state ever showed.
      retry: 1,
    },
  )

  const series = useMemo(() => query.data?.series ?? [], [query.data])

  // Default to every asset the first time data lands; keep the user's choice after.
  const visible = selected ?? defaultKeys ?? series.map((s) => s.key)
  const unavailable = query.data?.unavailable ?? []
  const options = [
    ...series.map((s) => ({ value: s.key, label: s.label })),
    // Listed but not selectable, so a missing instrument is visible as missing.
    ...unavailable.map((a) => ({ value: a.key, label: `${a.label} — no data`, disabled: true })),
  ]

  const chartSeries: ChartSeries[] = useMemo(() => {
    const soloIndex = isolated ? series.findIndex((s) => s.key === isolated) : -1
    // Alone in the frame, a series gains Bloomberg's blue gradient fill under
    // its line — the line itself keeps its own categorical colour, same as
    // when every series is shown together.
    if (soloIndex !== -1) {
      const solo = series[soloIndex]
      return [
        {
          key: solo.key,
          color: seriesColor(solo.key, soloIndex),
          values: solo.points.map((p) => p.value),
          area: true,
          gradient: true,
        },
      ]
    }
    return series.map((s, i) => ({
      key: s.key,
      color: seriesColor(s.key, i),
      values: s.points.map((p) => p.value),
    }))
  }, [series, isolated])

  const hidden = series.map((s) => s.key).filter((k) => !visible.includes(k))
  // Intraday points carry a full timestamp, so they get a clock label.
  const intraday = query.data?.intraday ?? false
  const xLabels = useMemo(
    () =>
      (series[0]?.points ?? []).map((p) => (intraday ? timeLabel(p.date) : dateLabel(p.date))),
    [series, intraday],
  )

  const meta = (
    <span className="flex items-center gap-2">
      {options.length > 0 && (
        <MultiSelect
          options={options}
          value={visible}
          onChange={setSelected}
          noun={noun}
          width={132}
          ghost
        />
      )}
      <Select
        options={RANGES.map((r) => ({ value: r, label: r }))}
        value={range}
        onChange={setRange}
        width={70}
        ghost
      />
    </span>
  )

  return (
    <Panel
      title={title}
      meta={meta}
      updatedAt={query.data?.updatedAt}
      stale={query.data?.stale}
      loading={query.isLoading}
      skeleton={<VolatilitySkeleton />}
      error={query.isError && !query.data}
      onRetry={() => query.refetch()}
      className={className}
      bodyClassName="flex-col lg:flex-row"
      bare
    >
      <LineChart
        series={chartSeries}
        hiddenKeys={hidden}
        focusKey={focus}
        xLabels={xLabels}
        yFormat={(v) => `${formatSigned(v)}%`}
        valueFormat={(v) => `${formatSigned(v)}%`}
        anchorZero
        endMarkers
        signedTooltip
        clipToHover={isolated != null}
        className="min-h-[180px]"
      />
      <LegendRail
        items={series.map((s, i) => ({
          key: s.key,
          color: seriesColor(s.key, i),
          value: s.changePct,
          level: s.last.toFixed(s.digits),
        }))}
        hiddenKeys={hidden}
        activeKey={isolated}
        onToggle={(key) => setIsolated((k) => (k === key ? null : key))}
        onHover={setFocus}
        format={(v) => `${formatSigned(v)}%`}
      />
    </Panel>
  )
}
