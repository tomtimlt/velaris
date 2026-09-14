import { useMemo } from 'react'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { trpc } from '@/providers/trpc'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import EmptyState from '@/components/macro/primitives/EmptyState'
import DataTable, { type Column } from '@/components/macro/primitives/DataTable'
import { StatCell } from '@/components/macro/primitives/StatCard'
import NumberInput from '@/components/macro/primitives/NumberInput'
import Tag from '@/components/macro/primitives/Tag'
import { ActionButton } from '@/components/macro/primitives/Modal'
import LineChart from '@/components/macro/chart/LineChart'
import WinRateDonut from '@/components/macro/chart/WinRateDonut'
import { CHART } from '@/components/macro/chart/palette'
import { dateLabel, monthLabel } from '@/components/macro/chart/format'
import type { StrategyId } from '../../api/lib/backtest/types'

const RANGES = ['30D', '90D', '6M', '1Y', '2Y', '5Y'] as const
type Range = (typeof RANGES)[number]

const CLASS_LABEL: Record<string, string> = {
  forex: 'Forex',
  equities: 'Equities',
  commodities: 'Commodities',
  crypto: 'Crypto',
}

function pct(v: number, d = 2): string {
  return `${(v * 100).toFixed(d)}%`
}

/**
 * Strategy backtest on the same OHLCV cache as /chart.
 */
export default function Backtest() {
  const [asset, setAsset] = useLocalState('macro:bt:asset', 'EURUSD')
  const [range, setRange] = useLocalState<Range>('macro:bt:range', '1Y')
  const [strategy, setStrategy] = useLocalState<StrategyId>('macro:bt:strat', 'smaCross')
  const [params, setParams] = useLocalState<Record<string, Record<string, number>>>('macro:bt:params', {})
  const [costBps, setCostBps] = useLocalState('macro:bt:cost', '1')
  const [stopAtr, setStopAtr] = useLocalState('macro:bt:stop', '0')
  const [targetAtr, setTargetAtr] = useLocalState('macro:bt:tgt', '0')

  const catalogue = trpc.backtest.assets.useQuery()
  const templates = trpc.backtest.templates.useQuery()
  const saved = trpc.backtest.list.useQuery()
  const saveMut = trpc.backtest.save.useMutation({ onSuccess: () => saved.refetch() })
  const removeMut = trpc.backtest.remove.useMutation({ onSuccess: () => saved.refetch() })

  const tmpl = templates.data?.templates.find((t) => t.id === strategy)
  const runParams = useMemo(() => {
    const next: Record<string, number> = { ...(params[strategy] ?? {}) }
    for (const p of tmpl?.params ?? []) {
      if (next[p.key] == null) next[p.key] = p.default
    }
    return next
  }, [params, strategy, tmpl])

  const input = useMemo(
    () => ({
      asset,
      range,
      strategy,
      params: runParams,
      costBps: Number(costBps) || 0,
      stopAtr: Number(stopAtr) || 0,
      targetAtr: Number(targetAtr) || 0,
    }),
    [asset, range, strategy, runParams, costBps, stopAtr, targetAtr],
  )

  const query = trpc.backtest.run.useQuery(input, { refetchInterval: pausedOnError(10 * 60_000) })
  const robustInput = useMemo(
    () => ({ ...input, grid: {} as Record<string, number[]>, folds: 3, trials: 80, seed: 1 }),
    [input],
  )
  const robust = trpc.backtest.robustness.useQuery(robustInput, { refetchInterval: pausedOnError(10 * 60_000) })
  const data = query.data
  const m = data?.metrics

  const assetOptions = (catalogue.data?.assets ?? []).map((a) => ({
    value: a.key,
    label: a.label,
    group: CLASS_LABEL[a.klass] ?? a.klass,
  }))

  const stratOptions = (templates.data?.templates ?? []).map((t) => ({
    value: t.id,
    label: t.name,
  }))

  const labels = (data?.dates ?? []).map((d) => (range === '1Y' || range === '2Y' || range === '5Y' ? monthLabel(d) : dateLabel(d)))

  const tradeColumns: Column<NonNullable<typeof data>['trades'][number]>[] = [
    { key: 'side', header: 'Side', cell: (t) => (t.side === 1 ? 'Long' : 'Short') },
    { key: 'in', header: 'Entry', cell: (t) => t.entryDate.slice(0, 10) },
    { key: 'out', header: 'Exit', hideOnMobile: true, cell: (t) => t.exitDate.slice(0, 10) },
    {
      key: 'ret',
      header: 'Return',
      align: 'right',
      cell: (t) => <span className={t.ret >= 0 ? 'tnum text-up' : 'tnum text-down'}>{pct(t.ret)}</span>,
    },
    { key: 'why', header: 'Exit', cell: (t) => t.reason },
  ]

  const shared = {
    updatedAt: data?.updatedAt,
    stale: data?.stale,
    loading: query.isLoading,
    error: query.isError && !data,
    onRetry: () => query.refetch(),
  }

  const wins = data?.trades.filter((t) => t.ret > 0).length ?? 0

  return (
    <div className="grid min-h-0 flex-1 grid-cols-12 gap-3 lg:h-full lg:grid-rows-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
      <GridCell index={0} span="col-span-12" minH="min-h-0">
        <Panel title="Strategy" meta={<span className="flex flex-wrap items-center gap-2">
          <Select options={assetOptions.length ? assetOptions : [{ value: asset, label: asset }]} value={asset} onChange={setAsset} width={132} contentWidth={220} ghost />
          <SegmentedControl<Range> options={RANGES.map((r) => ({ value: r, label: r }))} value={range} onChange={setRange} />
          <Select options={stratOptions.length ? stratOptions : [{ value: strategy, label: strategy }]} value={strategy} onChange={(v) => setStrategy(v as StrategyId)} width={160} contentWidth={220} ghost />
        </span>} className="flex-1" bare>
          <div className="flex flex-wrap items-end gap-3">
            {(tmpl?.params ?? []).map((p) => (
              <label key={p.key} className="flex w-28 flex-col gap-1">
                <span className="text-label-sm text-text-secondary">{p.label}</span>
                <NumberInput
                  value={String(runParams[p.key] ?? p.default)}
                  step={p.step != null ? String(p.step) : '1'}
                  onChange={(s) => {
                    const n = Number(s)
                    if (!Number.isFinite(n)) return
                    setParams((prev) => ({ ...prev, [strategy]: { ...prev[strategy], [p.key]: n } }))
                  }}
                />
              </label>
            ))}
            <label className="flex w-24 flex-col gap-1">
              <span className="text-label-sm text-text-secondary">Cost bps</span>
              <NumberInput value={costBps} onChange={setCostBps} step="0.1" />
            </label>
            <label className="flex w-24 flex-col gap-1">
              <span className="text-label-sm text-text-secondary">Stop ATR</span>
              <NumberInput value={stopAtr} onChange={setStopAtr} step="0.1" />
            </label>
            <label className="flex w-24 flex-col gap-1">
              <span className="text-label-sm text-text-secondary">Target ATR</span>
              <NumberInput value={targetAtr} onChange={setTargetAtr} step="0.1" />
            </label>
            <ActionButton variant="primary" onClick={() => saveMut.mutate(input)}>
              Save run
            </ActionButton>
            {data?.executedOnClose && (
              <Tag tone="neutral" title="This instrument has no real opens — fills use the next close">
                Filled on close
              </Tag>
            )}
          </div>
        </Panel>
      </GridCell>

      <GridCell index={1} span="col-span-12 lg:col-span-8" minH="min-h-[280px]" className="h-full">
        <Panel title="Equity" {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1" bare>
          {data && data.equity.length > 1 ? (
            <LineChart
              series={[
                { key: 'Strategy', color: CHART.accent, values: data.equity.map((v) => (v - 1) * 100), area: true },
                { key: 'Buy & hold', color: CHART.neutral, values: data.buyHold.map((v) => (v - 1) * 100), dashed: true },
              ]}
              xLabels={labels}
              yFormat={(v) => `${v.toFixed(1)}%`}
              signedTooltip
              className="min-h-0"
            />
          ) : (
            <EmptyState message="No equity curve" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={2} span="col-span-12 lg:col-span-4" minH="min-h-[280px]" className="h-full">
        <Panel title="Drawdown" {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1" bare>
          {data && data.drawdown.length > 1 ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              {m && (
                <div className="flex shrink-0 justify-center">
                  <WinRateDonut value={m.winRate} wins={wins} total={m.trades} size={96} />
                </div>
              )}
              <LineChart
                series={[{ key: 'DD', color: CHART.down, values: data.drawdown.map((v) => v * 100), area: true }]}
                xLabels={labels}
                yFormat={(v) => `${v.toFixed(1)}%`}
                className="min-h-0"
              />
            </div>
          ) : (
            <EmptyState message="No drawdown" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={3} span="col-span-12" minH="min-h-0">
        <Panel title="Metrics" {...shared} skeleton={<Skeleton className="h-24 w-full" />} className="flex-1" bodyClassName="p-0" bare>
          {m ? (
            <div className="grid grid-cols-2 gap-3 px-3 py-2 sm:grid-cols-4 lg:grid-cols-9">
              <StatCell className="px-0" label="Return" value={pct(m.totalReturn)} tone={m.totalReturn >= 0 ? 'up' : 'down'} />
              <StatCell className="px-0" label="CAGR" value={pct(m.cagr)} />
              <StatCell className="px-0" label="Sharpe" value={m.sharpe.toFixed(2)} />
              <StatCell className="px-0" label="Sortino" value={m.sortino.toFixed(2)} />
              <StatCell className="px-0" label="Calmar" value={m.calmar.toFixed(2)} />
              <StatCell className="px-0" label="Max DD" value={pct(m.maxDrawdown)} tone="down" />
              <StatCell className="px-0" label="DD bars" value={String(m.maxDrawdownBars)} />
              <StatCell className="px-0" label="Win rate" value={`${m.winRate.toFixed(1)}%`} />
              <StatCell className="px-0" label="Profit factor" value={m.profitFactor.toFixed(2)} />
              <StatCell className="px-0" label="Expectancy" value={pct(m.expectancy)} />
              <StatCell className="px-0" label="Payoff" value={m.payoff.toFixed(2)} />
              <StatCell className="px-0" label="Exposure" value={`${(m.exposure * 100).toFixed(0)}%`} />
              <StatCell className="px-0" label="Trades" value={String(m.trades)} />
              <StatCell className="px-0" label="Vol" value={pct(m.volatility)} />
              <StatCell className="px-0" label="OOS Sharpe" value={(robust.data?.walkForward.oosSharpe ?? 0).toFixed(2)} />
              <StatCell className="px-0" label="Degrade" value={(robust.data?.walkForward.degradation ?? 0).toFixed(2)} />
              <StatCell className="px-0" label="p(ruin)" value={`${((robust.data?.bootstrap.pRuin ?? 0) * 100).toFixed(0)}%`} />
              <StatCell className="px-0" label="Luck p" value={(robust.data?.permutation.pValue ?? 0).toFixed(2)} />
            </div>
          ) : (
            <EmptyState message="Run a strategy" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={4} span="col-span-12 lg:col-span-8" minH="min-h-[240px]" className="h-full">
        <Panel title="Trades" {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1" bodyClassName="p-0" bare>
          <DataTable
            columns={tradeColumns}
            rows={data?.trades ?? []}
            rowKey={(t, i) => `${t.entryBar}-${t.exitBar}-${i}`}
            empty={<EmptyState message="No trades — a signal on the last bar never fills" />}
          />
        </Panel>
      </GridCell>

      <GridCell index={5} span="col-span-12 lg:col-span-4" minH="min-h-[240px]" className="h-full">
        <Panel title="Saved runs" skeleton={<Skeleton className="h-full w-full" />} className="flex-1" bodyClassName="p-0" bare>
          <DataTable
            columns={[
              { key: 'a', header: 'Asset', cell: (r) => r.asset },
              { key: 's', header: 'Strat', cell: (r) => r.strategy },
              {
                key: 'sh',
                header: 'Sharpe',
                align: 'right',
                cell: (r) => <span className="tnum">{r.metrics.sharpe.toFixed(2)}</span>,
              },
              {
                key: 'x',
                header: '',
                cell: (r) => (
                  <button type="button" className="text-label-sm text-down" onClick={() => removeMut.mutate({ id: r.id })}>
                    Delete
                  </button>
                ),
              },
            ]}
            rows={saved.data?.runs ?? []}
            rowKey={(r) => r.id}
            empty={<EmptyState message="No saved runs" />}
          />
        </Panel>
      </GridCell>
    </div>
  )
}
