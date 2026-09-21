import { useMemo } from 'react'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { trpc } from '@/providers/trpc'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import DataTable, { type Column } from '@/components/macro/primitives/DataTable'
import EmptyState from '@/components/macro/primitives/EmptyState'
import { StatCell } from '@/components/macro/primitives/StatCard'
import LineChart, { type ChartSeries } from '@/components/macro/chart/LineChart'
import BarChart from '@/components/macro/chart/BarChart'
import WinRateDonut from '@/components/macro/chart/WinRateDonut'
import { CHART, SERIES_COLORS } from '@/components/macro/chart/palette'
import { movingAverage } from '@/components/macro/chart/smooth'

/** ~3-week centered window — strips daily noise, keeps the seasonal shape. */
const AVERAGE_SMOOTH = 21

type Years = '5' | '10' | '25'

const YEARS: { value: Years; label: string }[] = [
  { value: '5', label: '5Y' },
  { value: '10', label: '10Y' },
  { value: '25', label: '25Y' },
]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const CLASS_LABEL: Record<string, string> = {
  forex: 'Forex',
  equities: 'Equities',
  commodities: 'Commodities',
  crypto: 'Crypto',
}

const signed = (v: number, digits = 2) => `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`

const tone = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : 'neutral')

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' })
const fmtDate = (iso: string) => dateFmt.format(new Date(`${iso}T12:00:00Z`))

/** Inverse of the 0–364 seasonal path index (non-leap 2001 calendar). */
function dateOfDayIndex(idx: number): { month: number; day: number } {
  const d = new Date(Date.UTC(2001, 0, 1 + Math.min(364, Math.max(0, idx))))
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}

/**
 * Seasonality — the average intra-year path, plus a backtest of the same
 * calendar window traded every year.
 */
export default function Seasonality() {
  const [asset, setAsset] = useLocalState('macro:seasonality:asset', 'EURUSD')
  const [years, setYears] = useLocalState<Years>('macro:seasonality:years', '10')
  const [startMonth, setStartMonth] = useLocalState('macro:seasonality:sm', 8)
  const [startDay, setStartDay] = useLocalState('macro:seasonality:sd', 1)
  const [endMonth, setEndMonth] = useLocalState('macro:seasonality:em', 8)
  const [endDay, setEndDay] = useLocalState('macro:seasonality:ed', 30)

  const catalogue = trpc.seasonality.assets.useQuery()
  const query = trpc.seasonality.profile.useQuery(
    { asset, years },
    { refetchInterval: pausedOnError(6 * 60 * 60_000) },
  )
  const windowQuery = trpc.seasonality.window.useQuery(
    { asset, years, startMonth, startDay, endMonth, endDay },
    { refetchInterval: pausedOnError(6 * 60 * 60_000) },
  )

  const data = query.data
  const w = windowQuery.data
  const path = data?.path ?? []
  const yearly = data?.yearly ?? []
  const pathSeries: ChartSeries[] = useMemo(() => {
    const raw = path.map((p) => p.value)
    return [
      ...yearly.map((y, i) => ({
        key: String(y.year),
        color: SERIES_COLORS[i % SERIES_COLORS.length],
        values: y.values,
        opacity: 0.52,
        width: 1.45,
        silent: true,
      })),
      {
        key: 'Average',
        color: CHART.marker,
        values: movingAverage(raw, AVERAGE_SMOOTH),
        width: 2.4,
      },
    ]
  }, [path, yearly])

  const options = (catalogue.data?.assets ?? []).map((a) => ({
    value: a.key,
    label: a.label,
    group: CLASS_LABEL[a.klass] ?? a.klass,
  }))

  const shared = {
    updatedAt: data?.updatedAt,
    stale: data?.stale,
    loading: query.isLoading,
    error: query.isError && !data,
    onRetry: () => query.refetch(),
  }

  const windowState = {
    loading: windowQuery.isLoading,
    error: windowQuery.isError && !w,
    onRetry: () => windowQuery.refetch(),
  }

  const meta = (
    <span className="flex items-center gap-2">
      <Select
        options={options.length > 0 ? options : [{ value: asset, label: asset }]}
        value={asset}
        onChange={setAsset}
        width={132}
        contentWidth={220}
        searchable
        ghost
      />
      <SegmentedControl<Years> options={YEARS} value={years} onChange={setYears} />
    </span>
  )

  type Trade = NonNullable<typeof w>['trades'][number]

  const tradeColumns: Column<Trade>[] = [
    {
      key: 'year',
      header: 'Year',
      width: 'w-16',
      cell: (t) => <span className="tnum text-text-primary">{t.year}</span>,
    },
    {
      key: 'entry',
      header: 'Entry',
      hideOnMobile: true,
      cell: (t) => <span className="tnum text-text-secondary">{fmtDate(t.entryDate)}</span>,
    },
    {
      key: 'exit',
      header: 'Exit',
      hideOnMobile: true,
      cell: (t) => <span className="tnum text-text-secondary">{fmtDate(t.exitDate)}</span>,
    },
    {
      key: 'ret',
      header: 'Return',
      align: 'right',
      cell: (t) => (
        <span className={`tnum ${t.ret >= 0 ? 'text-up' : 'text-down'}`}>{signed(t.ret)}</span>
      ),
    },
    {
      key: 'runUp',
      header: 'Run-up',
      align: 'right',
      hideOnMobile: true,
      cell: (t) => <span className="tnum text-text-secondary">{signed(t.runUp)}</span>,
    },
    {
      key: 'dd',
      header: 'Drawdown',
      align: 'right',
      hideOnMobile: true,
      cell: (t) => <span className="tnum text-text-secondary">{signed(t.drawdown)}</span>,
    },
  ]

  const windowLabel =
    `${startDay} ${MONTHS[startMonth - 1]} → ${endDay} ${MONTHS[endMonth - 1]}`

  return (
    <div className="grid grid-cols-12 gap-3">
      {/* Seasonal path with the traded window shaded */}
      <GridCell index={0} span="col-span-12 lg:col-span-8" minH="min-h-[420px]">
        <Panel
          title="Seasonal Path"
          meta={meta}
          {...shared}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bare
        >
          <p className="mb-2 text-label-sm text-text-muted">
            Overlay Jan–Dec · drag to set the window · {windowLabel}
          </p>
          <LineChart
            series={pathSeries}
            xLabels={path.map((p) => p.label)}
            maxXLabels={12}
            tooltipTitle={(i) => {
              const d = new Date(Date.UTC(2001, 0, 1 + i))
              return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
            }}
            yFormat={(v) => v.toFixed(1)}
            valueFormat={(v) => v.toFixed(2)}
            zeroLine={false}
            band={w ? { start: w.startIdx, end: w.endIdx } : null}
            onBandChange={(start, end) => {
              const s = dateOfDayIndex(start)
              const e = dateOfDayIndex(end)
              setStartMonth(s.month)
              setStartDay(s.day)
              setEndMonth(e.month)
              setEndDay(e.day)
            }}
            className="min-h-[260px]"
          />
        </Panel>
      </GridCell>

      {/* Window backtest */}
      <GridCell index={1} span="col-span-12 lg:col-span-4" minH="min-h-[420px]">
        <Panel
          title={windowLabel}
          {...windowState}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bodyClassName="p-0"
          bare
          meta={
            w ? (
              <span className="text-mono-sm uppercase text-text-secondary">
                {w.years} years
              </span>
            ) : undefined
          }
        >
          {w && w.years > 0 ? (
            <>
              <div className="flex items-center justify-center py-4">
                <WinRateDonut value={w.winRate} wins={w.wins} total={w.years} />
              </div>

              <div className="px-4 pb-1 pt-3 text-section-label uppercase text-text-secondary">
                Returns
              </div>
              <div className="grid grid-cols-2 gap-3 px-4">
                <StatCell className="px-0" label="Average" value={signed(w.average)} tone={tone(w.average)} />
                <StatCell className="px-0" label="Median" value={signed(w.median)} tone={tone(w.median)} />
                <StatCell className="px-0" label="Best" value={signed(w.best)} tone="up" />
                <StatCell className="px-0" label="Worst" value={signed(w.worst)} tone="down" />
              </div>

              <div className="px-4 pb-1 pt-3 text-section-label uppercase text-text-secondary">
                Run-up &amp; drawdown
              </div>
              <div className="grid grid-cols-2 gap-3 px-4">
                <StatCell className="px-0" label="Avg run-up" value={signed(w.avgRunUp)} tone="up" />
                <StatCell className="px-0" label="Avg drawdown" value={signed(w.avgDrawdown)} tone="down" />
                <StatCell className="px-0" label="Max run-up" value={signed(w.maxRunUp)} tone="up" />
                <StatCell className="px-0" label="Max drawdown" value={signed(w.maxDrawdown)} tone="down" />
              </div>

              {!w.intraday && (
                <p className="px-4 py-3 text-label-sm leading-[16px] text-text-muted">
                  Excursions computed from daily closes — this instrument has no
                  intraday range published.
                </p>
              )}
            </>
          ) : (
            <EmptyState message="No completed window in range" />
          )}
        </Panel>
      </GridCell>

      {/* Per-year trades */}
      <GridCell index={2} span="col-span-12 lg:col-span-8" minH="min-h-[280px]">
        <Panel
          title="Historical Trades"
          {...windowState}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bodyClassName="p-0"
          bare
        >
          <DataTable
            columns={tradeColumns}
            rows={[...(w?.trades ?? [])].reverse()}
            rowKey={(t) => String(t.year)}
            empty={<EmptyState message="No completed window in range" />}
          />
        </Panel>
      </GridCell>

      {/* Calendar effects */}
      <GridCell index={3} span="col-span-12 lg:col-span-4" minH="min-h-[280px]">
        <Panel
          title="Average Monthly"
          {...shared}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bare
        >
          <BarChart
            data={data?.monthly ?? []}
            format={(v) => `${v.toFixed(2)}%`}
            maxLabels={12}
            className="min-h-[200px]"
          />
        </Panel>
      </GridCell>
    </div>
  )
}
