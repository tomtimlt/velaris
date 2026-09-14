import { useMemo } from 'react'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { trpc } from '@/providers/trpc'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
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

const ACCOUNT_CCY = ['USD', 'EUR', 'GBP', 'CHF', 'JPY', 'AUD', 'CAD', 'NZD'].map((c) => ({
  value: c,
  label: c,
}))

function pct(v: number, d = 2): string {
  return percent(v * 100, d)
}

function fmtLots(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })
}

function fmtMoney(n: number, ccy: string): string {
  return `${n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })} ${ccy}`
}

type StressRow = {
  id: string
  label: string
  covered: boolean
  uncovered: string[]
  portfolio: number | null
}

/**
 * Position-size calculator (MyFXBook-style lots from equity, risk % and stop)
 * plus a portfolio VaR board on the shared catalogue.
 */
export default function Risk() {
  const [pair, setPair] = useLocalState('macro:risk:pair', 'EURUSD')
  const [account, setAccount] = useLocalState('macro:risk:acc', 'USD')
  const [equity, setEquity] = useLocalState('macro:risk:lotEq', '10000')
  const [riskPct, setRiskPct] = useLocalState('macro:risk:lotRp', '1')
  const [stopPips, setStopPips] = useLocalState('macro:risk:lotSl', '50')

  const [range, setRange] = useLocalState<Range>('macro:risk:range', '5Y')
  const [method, setMethod] = useLocalState<Method>('macro:risk:method', 'riskParity')
  const [keys, setKeys] = useLocalState<string[]>('macro:risk:keys', DEFAULT_KEYS)

  const catalogue = trpc.risk.assets.useQuery()
  const lotsQuery = trpc.risk.lots.useQuery(
    {
      pair,
      account,
      equity: Number(equity) || 0,
      riskPct: (Number(riskPct) || 0) / 100,
      stopPips: Number(stopPips) || 0,
    },
    { refetchInterval: pausedOnError(60_000) },
  )

  const boardInput = useMemo(() => ({ range, method, keys }), [range, method, keys])
  const query = trpc.risk.board.useQuery(boardInput, { refetchInterval: pausedOnError(30 * 60_000) })

  const data = query.data
  const v = data?.var
  const w = data?.weights[method] ?? []
  const sized = lotsQuery.data

  const pairOptions = (catalogue.data?.assets ?? [])
    .filter((a) => a.klass === 'forex')
    .map((a) => ({ value: a.key, label: a.label, group: 'Forex' }))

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
      <GridCell index={0} span="col-span-12" minH="min-h-[220px]">
        <Panel
          title="Position Size"
          meta={
            <a
              href={`https://www.myfxbook.com/fr/forex-calculators/position-size/${pair}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-mono-sm uppercase text-text-secondary hover:text-accent"
            >
              MyFXBook method
            </a>
          }
          updatedAt={sized?.updatedAt}
          stale={sized?.stale}
          loading={lotsQuery.isLoading && !sized}
          error={lotsQuery.isError && !sized}
          onRetry={() => lotsQuery.refetch()}
          className="flex-1"
          bare
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex w-36 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Currency pair</span>
                <Select
                  options={pairOptions.length ? pairOptions : [{ value: pair, label: pair }]}
                  value={pair}
                  onChange={setPair}
                  width={144}
                  contentWidth={200}
                  searchable
                />
              </label>
              <label className="flex w-28 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Account currency</span>
                <Select options={ACCOUNT_CCY} value={account} onChange={setAccount} width={112} />
              </label>
              <label className="flex w-32 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Account size</span>
                <NumberInput value={equity} onChange={setEquity} />
              </label>
              <label className="flex w-28 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Risk</span>
                <NumberInput value={riskPct} onChange={setRiskPct} step="0.1" suffix="%" />
              </label>
              <label className="flex w-32 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">Stop loss</span>
                <NumberInput value={stopPips} onChange={setStopPips} step="1" suffix="pips" />
              </label>
            </div>
            {sized ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <StatCell
                  className="bg-bg-input/40"
                  label="Units"
                  value={sized.units.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                />
                <StatCell className="bg-bg-input/40" label="Standard lots" value={fmtLots(sized.lots)} />
                <StatCell className="bg-bg-input/40" label="Mini lots" value={fmtLots(sized.miniLots)} />
                <StatCell className="bg-bg-input/40" label="Micro lots" value={fmtLots(sized.microLots)} />
                <StatCell
                  className="bg-bg-input/40"
                  label="Amount at risk"
                  value={fmtMoney(sized.moneyRisk, account)}
                />
                <StatCell
                  className="bg-bg-input/40"
                  label="Pip value"
                  value={fmtMoney(sized.pipValue, account)}
                />
              </div>
            ) : (
              <EmptyState message="Enter account size, risk and stop to size the trade" />
            )}
            {sized?.price ? (
              <p className="text-label-sm text-text-muted">
                Spot {pair} {sized.price.toFixed(5)} · 1 standard lot = 100,000 units
              </p>
            ) : null}
          </div>
        </Panel>
      </GridCell>

      <GridCell index={1} span="col-span-12" minH="min-h-[140px]">
        <Panel
          title="Portfolio VaR"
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
                ghost
              />
            </span>
          }
          {...shared}
          skeleton={<Skeleton className="h-24 w-full" />}
          className="flex-1"
          bodyClassName="p-0"
          bare
        >
          {v ? (
            <div className="grid grid-cols-2 gap-3 px-3 py-2 sm:grid-cols-4 lg:grid-cols-9">
              <StatCell className="px-0" label="Hist. VaR 95" value={pct(v.historical)} tone="down" />
              <StatCell className="px-0" label="Param VaR" value={pct(v.parametric)} />
              <StatCell className="px-0" label="CF VaR" value={pct(v.cornish)} />
              <StatCell className="px-0" label="CVaR" value={pct(v.es)} tone="down" />
              <StatCell className="px-0" label="EWMA σ" value={pct(v.ewma)} />
              <StatCell className="px-0" label="MAD" value={pct(v.mad)} />
              <StatCell className="px-0" label="Avg DD" value={pct(v.avgDd)} />
              <StatCell className="px-0" label="Ulcer" value={pct(v.ulcer)} />
              <StatCell className="px-0" label="CDaR" value={pct(v.cdar)} />
            </div>
          ) : (
            <EmptyState message="Select at least two assets" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={2} span="col-span-12 lg:col-span-7" minH="min-h-[280px]">
        <Panel title={`Weights · ${METHOD_LABEL[method]}`} {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1" bare>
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

      <GridCell index={3} span="col-span-12 lg:col-span-5" minH="min-h-[280px]">
        <Panel
          title="Stress"
          {...shared}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bodyClassName="p-0"
          bare
        >
          <DataTable
            columns={stressCols}
            rows={data?.stress ?? []}
            rowKey={(r) => r.id}
            empty={<EmptyState message="No scenario covered by this window" />}
          />
        </Panel>
      </GridCell>
    </div>
  )
}
