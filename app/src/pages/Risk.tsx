import { useMemo } from 'react'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { trpc } from '@/providers/trpc'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import MultiSelect from '@/components/macro/primitives/MultiSelect'
import EmptyState from '@/components/macro/primitives/EmptyState'
import DataTable, { type Column } from '@/components/macro/primitives/DataTable'
import { StatCell } from '@/components/macro/primitives/StatCard'
import NumberInput from '@/components/macro/primitives/NumberInput'
import BarChart from '@/components/macro/chart/BarChart'
import { CHART } from '@/components/macro/chart/palette'
import { percent } from '@/components/macro/chart/format'

const RANGES = ['90D', '1Y', '2Y', '5Y'] as const
type Range = (typeof RANGES)[number]

const METHODS = ['minVariance', 'maxSharpe', 'riskParity', 'hrp'] as const
type Method = (typeof METHODS)[number]

const METHOD_LABEL: Record<Method, string> = {
  minVariance: 'Min var',
  maxSharpe: 'Max Sharpe',
  riskParity: 'Risk parity',
  hrp: 'HRP',
}

const CLASS_LABEL: Record<string, string> = {
  forex: 'Forex',
  equities: 'Equities',
  commodities: 'Commodities',
  crypto: 'Crypto',
}

const DEFAULT_KEYS = ['SPX', 'NDX', 'DJI', 'GOLD', 'WTI', 'SILVER', 'BTC', 'ETH', 'EURUSD', 'GBPUSD']

function pct(v: number, d = 2): string {
  return percent(v * 100, d)
}

type StressRow = {
  id: string
  label: string
  covered: boolean
  uncovered: string[]
  portfolio: number | null
}

/**
 * Portfolio risk on the shared catalogue: VaR, long-only allocators, and
 * historical stress windows replayed on real returns.
 */
export default function Risk() {
  const [range, setRange] = useLocalState<Range>('macro:risk:range', '5Y')
  const [method, setMethod] = useLocalState<Method>('macro:risk:method', 'riskParity')
  const [keys, setKeys] = useLocalState<string[]>('macro:risk:keys', DEFAULT_KEYS)
  const [winRate, setWinRate] = useLocalState('macro:risk:wr', '0.55')
  const [payoff, setPayoff] = useLocalState('macro:risk:pay', '1.5')
  const [equity, setEquity] = useLocalState('macro:risk:eq', '100000')
  const [riskPct, setRiskPct] = useLocalState('macro:risk:rp', '0.01')
  const [atr, setAtr] = useLocalState('macro:risk:atr', '1')
  const [stopDist, setStopDist] = useLocalState('macro:risk:stop', '1')

  const catalogue = trpc.risk.assets.useQuery()
  const boardInput = useMemo(() => ({ range, method, keys }), [range, method, keys])
  const query = trpc.risk.board.useQuery(boardInput, { refetchInterval: pausedOnError(30 * 60_000) })
  const sizeInput = useMemo(
    () => ({
      winRate: Number(winRate) || 0,
      payoff: Number(payoff) || 0,
      fraction: 0.25,
      equity: Number(equity) || 0,
      riskPct: Number(riskPct) || 0,
      atr: Number(atr) || 0,
      atrMult: 2,
      price: 1,
      stopDist: Number(stopDist) || 0,
    }),
    [winRate, payoff, equity, riskPct, atr, stopDist],
  )
  const sizing = trpc.risk.sizing.useQuery(sizeInput, { refetchInterval: pausedOnError(30 * 60_000) })

  const data = query.data
  const v = data?.var
  const w = data?.weights[method] ?? []

  const options = (catalogue.data?.assets ?? []).map((a) => ({
    value: a.key,
    label: a.label,
    group: CLASS_LABEL[a.klass] ?? a.klass,
  }))

  const weightBars = (data?.keys ?? []).map((k, i) => ({ label: k, value: (w[i] ?? 0) * 100 }))

  const stressCols: Column<StressRow>[] = [
    { key: 's', header: 'Scenario', cell: (r) => r.label },
    {
      key: 'p',
      header: 'Portfolio',
      align: 'right',
      cell: (r) =>
        r.portfolio == null ? (
          '—'
        ) : (
          <span className={r.portfolio >= 0 ? 'tnum text-up' : 'tnum text-down'}>{pct(r.portfolio)}</span>
        ),
    },
    {
      key: 'c',
      header: 'Cover',
      cell: (r) => (r.covered ? 'Full' : r.uncovered.length ? `${r.uncovered.length} uncovered` : '—'),
    },
  ]

  const shared = {
    updatedAt: data?.updatedAt,
    stale: data?.stale,
    loading: query.isLoading,
    error: query.isError && !data,
    onRetry: () => query.refetch(),
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-12 gap-3 lg:h-full lg:grid-rows-[auto_minmax(0,1fr)_auto]">
      <GridCell index={0} span="col-span-12" minH="min-h-[180px]">
        <Panel
          title="Risk"
          meta={
            <span className="flex flex-wrap items-center gap-2">
              <SegmentedControl<Range>
                options={RANGES.map((r) => ({ value: r, label: r }))}
                value={range}
                onChange={setRange}
              />
              <SegmentedControl<Method>
                options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))}
                value={method}
                onChange={setMethod}
              />
              <MultiSelect
                options={options.length ? options : DEFAULT_KEYS.map((k) => ({ value: k, label: k }))}
                value={keys}
                onChange={setKeys}
                noun="ASSETS"
                minSelected={2}
                width={140}
                contentWidth={240}
              />
            </span>
          }
          {...shared}
          skeleton={<Skeleton className="h-24 w-full" />}
          className="flex-1"
          bodyClassName="p-0"
        >
          {v ? (
            <div className="grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-4 lg:grid-cols-9">
              <StatCell label="Hist. VaR 95" value={pct(v.historical)} tone="down" />
              <StatCell label="Param VaR" value={pct(v.parametric)} />
              <StatCell label="CF VaR" value={pct(v.cornish)} />
              <StatCell label="CVaR" value={pct(v.es)} tone="down" />
              <StatCell label="EWMA σ" value={pct(v.ewma)} />
              <StatCell label="MAD" value={pct(v.mad)} />
              <StatCell label="Avg DD" value={pct(v.avgDd)} />
              <StatCell label="Ulcer" value={pct(v.ulcer)} />
              <StatCell label="CDaR" value={pct(v.cdar)} />
            </div>
          ) : (
            <EmptyState message="Select at least two assets" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={1} span="col-span-12 lg:col-span-7" minH="min-h-[280px]">
        <Panel title={`Weights · ${METHOD_LABEL[method]}`} {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1">
          {weightBars.length ? (
            <BarChart
              data={weightBars}
              signed={false}
              color={CHART.accent}
              showLabels
              showValues
              format={(x) => `${x.toFixed(0)}%`}
              className="min-h-[220px]"
            />
          ) : (
            <EmptyState message="No weights" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={2} span="col-span-12 lg:col-span-5" minH="min-h-[280px]">
        <Panel
          title="Stress"
          {...shared}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bodyClassName="p-0"
        >
          <DataTable
            columns={stressCols}
            rows={data?.stress ?? []}
            rowKey={(r) => r.id}
            empty={<EmptyState message="No scenario covered by this window" />}
          />
        </Panel>
      </GridCell>

      <GridCell index={3} span="col-span-12" minH="min-h-[180px]">
        <Panel title="Sizing" className="flex-1">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex w-24 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Win rate</span>
                <NumberInput value={winRate} onChange={setWinRate} step="0.01" />
              </label>
              <label className="flex w-24 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Payoff</span>
                <NumberInput value={payoff} onChange={setPayoff} step="0.1" />
              </label>
              <label className="flex w-28 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Equity</span>
                <NumberInput value={equity} onChange={setEquity} />
              </label>
              <label className="flex w-24 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Risk %</span>
                <NumberInput value={riskPct} onChange={setRiskPct} step="0.001" />
              </label>
              <label className="flex w-24 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">ATR</span>
                <NumberInput value={atr} onChange={setAtr} step="0.1" />
              </label>
              <label className="flex w-24 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Stop dist</span>
                <NumberInput value={stopDist} onChange={setStopDist} step="0.1" />
              </label>
            </div>
            {sizing.data && (
              <div className="grid grid-cols-2 divide-x divide-y divide-border rounded-lg border border-border sm:grid-cols-4">
                <StatCell label="¼ Kelly" value={pct(sizing.data.kelly, 1)} />
                <StatCell label="Full Kelly" value={pct(sizing.data.fullKelly, 1)} />
                <StatCell label="Fixed frac" value={sizing.data.fixed.toFixed(2)} />
                <StatCell label="ATR units" value={sizing.data.atrUnits.toFixed(2)} />
              </div>
            )}
          </div>
        </Panel>
      </GridCell>
    </div>
  )
}
