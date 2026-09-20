import { useMemo, useState } from 'react'
import { pausedOnError, useLocalState } from './hooks'
import { trpc } from '@/providers/trpc'
import Panel from './Panel'
import Skeleton from './Skeleton'
import { formatSigned } from './utils'
import LineChart, { type ChartSeries } from './chart/LineChart'
import LegendRail from './chart/LegendRail'
import { CCY_COLORS, CHART } from './chart/palette'
import { dateLabel, timeLabel } from './chart/format'
import Select from './primitives/Select'

type Range = '24H' | '7D' | '30D' | '1Y'
const RANGES: Range[] = ['24H', '7D', '30D', '1Y']

type Point = { date: string; value: number }
type Series = { currency: string; changePct: number; points: Point[] }

function StrengthSkeleton() {
  return (
    <div className="flex h-full gap-2">
      <Skeleton className="min-h-[260px] flex-1" />
      <div className="hidden w-[148px] flex-col gap-1.5 lg:flex">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-7 w-full" />
        ))}
      </div>
    </div>
  )
}

/** CURRENCY STRENGTH panel. Data: trpc.market.fxStrength (15min). */
export default function CurrencyStrength({ className }: { className?: string }) {
  const [range, setRange] = useLocalState<Range>('macro:fxstrength:range:v2', '24H')
  const query = trpc.market.fxStrength.useQuery(
    { range },
    // Same cadence as Asset Overview: 15-minute bars don't need polling more
    // often than every 3 minutes, and the daily windows barely move.
    { refetchInterval: pausedOnError(range === '24H' ? 3 * 60_000 : 15 * 60_000) },
  )
  const [focus, setFocus] = useState<string | null>(null)
  /** Currency shown alone in the chart. Set by clicking a legend row. */
  const [isolated, setIsolated] = useState<string | null>(null)

  const series: Series[] = useMemo(() => query.data?.series ?? [], [query.data])

  const chartSeries: ChartSeries[] = useMemo(() => {
    const solo = isolated ? series.find((s) => s.currency === isolated) : undefined
    // Alone in the frame, a series gains Bloomberg's blue gradient fill under
    // its line — the line itself keeps its own categorical colour, same as
    // when every currency is shown together.
    if (solo) {
      return [
        {
          key: solo.currency,
          color: CCY_COLORS[solo.currency] ?? CHART.neutral,
          values: solo.points.map((p) => p.value),
          area: true,
          gradient: true,
        },
      ]
    }
    return series.map((s) => ({
      key: s.currency,
      color: CCY_COLORS[s.currency] ?? CHART.neutral,
      values: s.points.map((p) => p.value),
    }))
  }, [series, isolated])

  // 24H points carry a full timestamp; the daily ranges carry a bare date.
  // `dateLabel` (not the weekday-only `dayLabel`) so 30D/1Y stay readable —
  // "MON 12" repeats every week with no month to disambiguate a year of them.
  const intraday = query.data?.intraday ?? false
  const xLabels = useMemo(
    () => (series[0]?.points ?? []).map((p) => (intraday ? timeLabel(p.date) : dateLabel(p.date))),
    [series, intraday],
  )

  const meta = (
    <span className="flex items-center gap-2">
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
      title="Currency Strength"
      meta={meta}
      updatedAt={query.data?.updatedAt}
      stale={query.data?.stale}
      loading={query.isLoading}
      skeleton={<StrengthSkeleton />}
      error={query.isError && !query.data}
      onRetry={() => query.refetch()}
      className={className}
      bodyClassName="flex-col lg:flex-row"
      bare
    >
      <LineChart
        series={chartSeries}
        focusKey={focus}
        xLabels={xLabels}
        yFormat={(v) => formatSigned(v)}
        valueFormat={(v) => `${formatSigned(v)}%`}
        anchorZero
        endMarkers
        signedTooltip
        clipToHover={isolated != null}
        className="min-h-[260px]"
      />
      <LegendRail
        items={series.map((s) => ({
          key: s.currency,
          color: CCY_COLORS[s.currency] ?? CHART.neutral,
          value: s.changePct,
        }))}
        activeKey={isolated}
        onToggle={(key) => setIsolated((k) => (k === key ? null : key))}
        onHover={setFocus}
        format={(v) => `${formatSigned(v)}%`}
      />
    </Panel>
  )
}
