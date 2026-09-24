import { useMemo } from 'react'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import Tag from '@/components/macro/primitives/Tag'
import { Meter } from '@/components/macro/primitives/Bars'
import { StatCell } from '@/components/macro/primitives/StatCard'
import DataTable, { type Column } from '@/components/macro/primitives/DataTable'
import LineChart from '@/components/macro/chart/LineChart'
import { CHART } from '@/components/macro/chart/palette'
import { formatCountdown, pausedOnError, useLocalState, useTicker } from '@/components/macro/hooks'
import { formatSigned } from '@/components/macro/utils'

type Bank = 'FED' | 'ECB' | 'BOE' | 'BOJ' | 'RBA' | 'BOC' | 'SNB' | 'RBNZ'

type Meeting = {
  date: string
  cut: number
  hold: number
  hike: number
  expectedBps: number
  baseCase: 'CUT' | 'HOLD' | 'HIKE'
}

const meetingFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: '2-digit',
})

function fmtMeeting(iso: string): string {
  return meetingFmt.format(new Date(`${iso}T12:00:00Z`)).replace(/ /g, ' ')
}

function OutcomeBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-section-label uppercase text-text-secondary">{label}</span>
        <span className="tnum text-value-sm text-text-primary">{value.toFixed(1)}%</span>
      </div>
      <Meter value={value} color={color} className="mt-1.5" />
    </div>
  )
}

function RatesSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  )
}

/**
 * Policy-rate outlook.
 *
 * For the Fed the probabilities are market prices; for the other banks they
 * are implied by the sovereign curve, which the header states explicitly.
 */
export default function InterestRates() {
  const [bank, setBank] = useLocalState<Bank>('macro:rates:bank', 'FED')
  const now = useTicker()
  const query = trpc.rates.outlook.useQuery({ bank }, { refetchInterval: pausedOnError(10 * 60_000) })

  const data = query.data
  const next = data?.meetings[0]
  const meetings = useMemo(() => (data?.meetings ?? []) as Meeting[], [data])

  const methodTag =
    data?.method === 'market' ? (
      <Tag tone="accent">Market-implied</Tag>
    ) : data ? (
      <Tag tone="neutral" title="Derived from the yield curve — no key-less market source exists for this bank">
        Curve-implied
      </Tag>
    ) : null

  const bankSelect = (
    <Select
      options={[
        { value: 'FED', label: 'FED' },
        { value: 'ECB', label: 'ECB' },
        { value: 'BOE', label: 'BOE' },
        { value: 'BOJ', label: 'BOJ' },
        { value: 'RBA', label: 'RBA' },
        { value: 'BOC', label: 'BOC' },
        { value: 'SNB', label: 'SNB' },
        { value: 'RBNZ', label: 'RBNZ' },
      ]}
      value={bank}
      onChange={setBank}
      width={84}
      ghost
    />
  )

  const columns: Column<Meeting>[] = [
    { key: 'date', header: 'Date', cell: (m) => <span className="tnum">{fmtMeeting(m.date)}</span> },
    {
      key: 'countdown',
      header: 'Countdown',
      hideOnMobile: true,
      cell: (m) => (
        <span className="tnum text-text-secondary">
          {formatCountdown(Date.parse(`${m.date}T18:00:00Z`), now) ?? '—'}
        </span>
      ),
    },
    {
      key: 'cut',
      header: 'Cut',
      align: 'right',
      cell: (m) => (
        <span className={cn('tnum', m.cut > 0 ? 'text-up' : 'text-text-muted')}>
          {m.cut.toFixed(1)}%
        </span>
      ),
    },
    {
      key: 'hold',
      header: 'Hold',
      align: 'right',
      cell: (m) => <span className="tnum text-text-primary">{m.hold.toFixed(1)}%</span>,
    },
    {
      key: 'hike',
      header: 'Hike',
      align: 'right',
      cell: (m) => (
        <span className={cn('tnum', m.hike > 0 ? 'text-down' : 'text-text-muted')}>
          {m.hike.toFixed(1)}%
        </span>
      ),
    },
    {
      key: 'expected',
      header: 'Expected',
      align: 'right',
      cell: (m) => (
        <span
          className={cn(
            'tnum',
            m.expectedBps === 0
              ? 'text-text-secondary'
              : m.expectedBps > 0
                ? 'text-down'
                : 'text-up',
          )}
        >
          {formatSigned(m.expectedBps, 1)} bps
        </span>
      ),
    },
    {
      key: 'base',
      header: 'Base case',
      align: 'right',
      cell: (m) => (
        <span
          className={cn(
            'text-mono-sm font-semibold uppercase',
            m.baseCase === 'HOLD'
              ? 'text-text-primary'
              : m.baseCase === 'HIKE'
                ? 'text-down'
                : 'text-up',
          )}
        >
          {m.baseCase}
        </span>
      ),
    },
  ]

  const panelState = {
    updatedAt: data?.updatedAt,
    stale: data?.stale,
    loading: query.isLoading,
    error: query.isError && !data,
    onRetry: () => query.refetch(),
  }

  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full lg:min-h-[760px] lg:grid-rows-2">
      {/* Next decision */}
      <GridCell index={0} span="col-span-12 lg:col-span-5">
        <Panel
          title="Next Decision"
          meta={
            <span className="flex items-center gap-2">
              {methodTag}
              {bankSelect}
            </span>
          }
          {...panelState}
          skeleton={<RatesSkeleton />}
          className="flex-1"
          bodyClassName="p-0"
          bare
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCell label="Base case" value={next?.baseCase ?? '—'} />
            <StatCell
              label="Expected"
              value={next ? `${formatSigned(next.expectedBps, 1)} bps` : '—'}
              // A zero move is neither hawkish nor dovish, so it stays neutral
              // rather than borrowing the colour of a hike.
              tone={
                !next || next.expectedBps === 0
                  ? 'neutral'
                  : next.expectedBps > 0
                    ? 'down'
                    : 'up'
              }
            />
            <StatCell
              label="Policy rate"
              value={data ? `${data.policyRate.toFixed(2)}%` : '—'}
            />
            <StatCell label="Meeting" value={next ? fmtMeeting(next.date) : '—'} />
          </div>
          <div className="flex flex-col gap-4 p-4">
            <OutcomeBar label="Hold" value={next?.hold ?? 0} color="bg-text-secondary" />
            <OutcomeBar label="Hike" value={next?.hike ?? 0} color="bg-down" />
            <OutcomeBar label="Cut" value={next?.cut ?? 0} color="bg-up" />
          </div>
        </Panel>
      </GridCell>

      {/* Yield curve */}
      <GridCell index={1} span="col-span-12 lg:col-span-7">
        <Panel
          title="Yield Curve"
          meta={
            data?.curveSource ? (
              <span className="truncate text-mono-sm text-text-muted">
                {data.curveSource}
                {data.curveAsOf ? ` · ${fmtMeeting(data.curveAsOf)}` : ''}
              </span>
            ) : null
          }
          {...panelState}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bare
        >
          <LineChart
            series={[
              {
                key: 'Yield',
                color: CHART.up,
                values: (data?.curve ?? []).map((p) => p.yield),
                area: true,
              },
            ]}
            xLabels={(data?.curve ?? []).map((p) => p.label)}
            maxXLabels={11}
            yFormat={(v) => `${v.toFixed(2)}%`}
            valueFormat={(v) => `${v.toFixed(2)}%`}
            zeroLine={false}
            endMarkers
            className="min-h-[200px]"
          />
        </Panel>
      </GridCell>

      {/* Future meetings */}
      <GridCell index={2} span="col-span-12 lg:col-span-7">
        <Panel title="Future Meetings" {...panelState} skeleton={<RatesSkeleton />} className="flex-1" bodyClassName="p-0" bare>
          <DataTable columns={columns} rows={meetings} rowKey={(m) => m.date} />
        </Panel>
      </GridCell>

      {/* Expected policy path */}
      <GridCell index={3} span="col-span-12 lg:col-span-5">
        <Panel
          title="Expected Policy Path"
          {...panelState}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bare
        >
          {(() => {
            const today = data?.pathToday ?? []
            const week = data?.pathWeek ?? []
            const month = data?.pathMonth ?? []
            const dates = [...new Set([...today, ...week, ...month].map((p) => p.date))].sort()
            const asOf = today[0]?.date
            const valuesOf = (pts: { date: string; rate: number }[]) => {
              const map = new Map(pts.map((p) => [p.date, p.rate]))
              let last = pts[0]?.rate ?? 0
              return dates.map((d) => {
                const v = map.get(d)
                if (v != null) last = v
                return last
              })
            }
            return (
              <LineChart
                series={[
                  today.length
                    ? { key: 'Today', color: CHART.accent, values: valuesOf(today), width: 2 }
                    : null,
                  week.length
                    ? { key: '1 week ago', color: CHART.warn, values: valuesOf(week), dashed: true }
                    : null,
                  month.length
                    ? { key: '1 month ago', color: CHART.isolate, values: valuesOf(month), dashed: true }
                    : null,
                ].filter((s): s is NonNullable<typeof s> => s != null)}
                xLabels={dates.map((d) => (d === asOf ? 'Now' : fmtMeeting(d)))}
                maxXLabels={8}
                yFormat={(v) => `${v.toFixed(2)}%`}
                valueFormat={(v) => `${v.toFixed(2)}%`}
                zeroLine={false}
                endMarkers
                className="min-h-[200px]"
              />
            )
          })()}
        </Panel>
      </GridCell>
    </div>
  )
}
