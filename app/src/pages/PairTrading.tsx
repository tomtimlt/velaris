import { useMemo } from 'react'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { trpc } from '@/providers/trpc'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import EmptyState from '@/components/macro/primitives/EmptyState'
import DataTable, { type Column } from '@/components/macro/primitives/DataTable'
import { StatCell } from '@/components/macro/primitives/StatCard'
import Tag from '@/components/macro/primitives/Tag'
import NumberInput from '@/components/macro/primitives/NumberInput'
import LineChart from '@/components/macro/chart/LineChart'
import { CHART } from '@/components/macro/chart/palette'
import { dateLabel } from '@/components/macro/chart/format'

const RANGES = ['90D', '1Y', '2Y', '5Y'] as const
type Range = (typeof RANGES)[number]

const CLASSES = ['forex', 'equities', 'commodities', 'crypto'] as const
type Klass = (typeof CLASSES)[number]

const CLASS_LABEL: Record<string, string> = {
  forex: 'Forex',
  equities: 'Equities',
  commodities: 'Commodities',
  crypto: 'Crypto',
}

type Scope = 'class' | 'all'

type PairRow = {
  a: string
  b: string
  klass: string
  n: number
  corr: number
  beta: number
  adfT: number
  cointegrated: boolean
  halfLife: number | null
  score: number
}

/**
 * Intra-class pair screener (FX = 378 pairs on first paint) plus a z-score
 * mean-reversion backtest on the Engle-Granger residual.
 */
export default function PairTrading() {
  const [range, setRange] = useLocalState<Range>('macro:pair:range', '1Y')
  const [scope, setScope] = useLocalState<Scope>('macro:pair:scope', 'class')
  const [klass, setKlass] = useLocalState<Klass>('macro:pair:klass', 'forex')
  const [pair, setPair] = useLocalState('macro:pair:ab', 'EURUSD|GBPUSD')
  const [lookback, setLookback] = useLocalState('macro:pair:lb', '20')
  const [entry, setEntry] = useLocalState('macro:pair:entry', '2')
  const [exit, setExit] = useLocalState('macro:pair:exit', '0.5')

  const [a, b] = pair.split('|')

  const screenInput = useMemo(() => ({ range, scope, klass }), [range, scope, klass])
  const screen = trpc.pairs.screen.useQuery(screenInput, { refetchInterval: pausedOnError(30 * 60_000) })

  const detailInput = useMemo(
    () => ({
      range,
      scope,
      klass,
      a: a || 'EURUSD',
      b: b || 'GBPUSD',
      lookback: Number(lookback) || 20,
      entry: Number(entry) || 2,
      exit: Number(exit) || 0.5,
    }),
    [range, scope, klass, a, b, lookback, entry, exit],
  )
  const detail = trpc.pairs.detail.useQuery(detailInput, { refetchInterval: pausedOnError(30 * 60_000) })

  const rows = screen.data?.rows ?? []
  const d = detail.data

  const columns: Column<PairRow>[] = [
    { key: 'a', header: 'A', cell: (r) => r.a },
    { key: 'b', header: 'B', cell: (r) => r.b },
    {
      key: 'rho',
      header: 'ρ',
      align: 'right',
      cell: (r) => <span className="tnum">{r.corr.toFixed(2)}</span>,
    },
    {
      key: 'adf',
      header: 'ADF t',
      align: 'right',
      hideOnMobile: true,
      cell: (r) => <span className="tnum">{r.adfT.toFixed(2)}</span>,
    },
    {
      key: 'hl',
      header: 'Half-life',
      align: 'right',
      cell: (r) => <span className="tnum">{r.halfLife == null ? '—' : r.halfLife.toFixed(1)}</span>,
    },
    {
      key: 'eg',
      header: '',
      cell: (r) => (r.cointegrated ? <Tag tone="up">EG</Tag> : null),
    },
  ]

  return (
    <div className="grid min-h-0 flex-1 grid-cols-12 gap-3 lg:h-full lg:grid-rows-1">
      <GridCell index={0} span="col-span-12 lg:col-span-7" minH="min-h-[420px]" className="h-full">
        <Panel
          title={`${a} / ${b}`}
          meta={
            <span className="flex flex-wrap items-center gap-2">
              <label className="flex w-20 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Lookback</span>
                <NumberInput value={lookback} onChange={setLookback} />
              </label>
              <label className="flex w-16 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Entry z</span>
                <NumberInput value={entry} onChange={setEntry} step="0.1" />
              </label>
              <label className="flex w-16 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Exit z</span>
                <NumberInput value={exit} onChange={setExit} step="0.1" />
              </label>
            </span>
          }
          updatedAt={d?.updatedAt}
          stale={d?.stale}
          loading={detail.isLoading}
          error={detail.isError && !d}
          onRetry={() => detail.refetch()}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bare
        >
          {d && d.dates.length > 1 ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <div className="grid shrink-0 grid-cols-3 gap-3">
                <StatCell className="bg-bg-input/40" label="Hedge β" value={d.beta.toFixed(3)} />
                <StatCell className="bg-bg-input/40" label="Trades" value={String(d.trades)} />
                <StatCell className="bg-bg-input/40" label="Win rate" value={`${(d.winRate * 100).toFixed(0)}%`} />
              </div>
              <LineChart
                series={[
                  {
                    key: 'z',
                    color: CHART.accent,
                    values: d.z.filter((v): v is number => v != null),
                  },
                ]}
                xLabels={d.dates.filter((_, i) => d.z[i] != null).map(dateLabel)}
                yFormat={(v) => v.toFixed(1)}
                zeroLine
                anchorZero
                className="min-h-0"
              />
              <LineChart
                series={[{ key: 'PnL', color: CHART.isolate, values: d.equity, area: true }]}
                xLabels={d.dates.map(dateLabel)}
                className="min-h-0"
              />
            </div>
          ) : (
            <EmptyState message="Select a pair" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={1} span="col-span-12 lg:col-span-5" minH="min-h-[420px]" className="h-full">
        <Panel
          title="Screener"
          meta={
            <span className="flex flex-wrap items-center gap-2">
              <SegmentedControl<Scope>
                options={[
                  { value: 'class', label: 'Class' },
                  { value: 'all', label: 'All' },
                ]}
                value={scope}
                onChange={setScope}
              />
              {scope === 'class' && (
                <SegmentedControl<Klass>
                  options={CLASSES.map((c) => ({ value: c, label: CLASS_LABEL[c] }))}
                  value={klass}
                  onChange={setKlass}
                />
              )}
              <SegmentedControl<Range>
                options={RANGES.map((r) => ({ value: r, label: r }))}
                value={range}
                onChange={setRange}
              />
            </span>
          }
          updatedAt={screen.data?.updatedAt}
          stale={screen.data?.stale}
          loading={screen.isLoading}
          error={screen.isError && !screen.data}
          onRetry={() => screen.refetch()}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bodyClassName="p-0"
          bare
        >
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(r) => `${r.a}|${r.b}`}
            onRowClick={(r) => setPair(`${r.a}|${r.b}`)}
            rowClassName={(r) => (r.a === a && r.b === b ? 'bg-bg-input' : undefined)}
            empty={<EmptyState message="No pairs in this universe" />}
          />
        </Panel>
      </GridCell>
    </div>
  )
}
