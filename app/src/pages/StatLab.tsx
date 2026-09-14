import { useMemo } from 'react'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { trpc } from '@/providers/trpc'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import EmptyState from '@/components/macro/primitives/EmptyState'
import Tag from '@/components/macro/primitives/Tag'
import { StatCell } from '@/components/macro/primitives/StatCard'
import LineChart from '@/components/macro/chart/LineChart'
import BarChart from '@/components/macro/chart/BarChart'
import { CHART } from '@/components/macro/chart/palette'
import { dateLabel, monthLabel, percent } from '@/components/macro/chart/format'

const RANGES = ['90D', '1Y', '2Y', '5Y'] as const
type Range = (typeof RANGES)[number]

const CLASS_LABEL: Record<string, string> = {
  forex: 'Forex',
  equities: 'Equities',
  commodities: 'Commodities',
  crypto: 'Crypto',
}

function pct(v: number, d = 2): string {
  return percent(v * 100, d)
}

/**
 * Univariate diagnostics on the shared catalogue — ADF, ACF/PACF, Hurst,
 * half-life, and an optional OLS against a second asset.
 */
export default function StatLab() {
  const [asset, setAsset] = useLocalState('macro:stat:asset', 'EURUSD')
  const [vs, setVs] = useLocalState('macro:stat:vs', 'GBPUSD')
  const [range, setRange] = useLocalState<Range>('macro:stat:range', '1Y')

  const catalogue = trpc.statLab.assets.useQuery()
  const input = useMemo(
    () => ({ asset, range, vs: vs === asset ? undefined : vs }),
    [asset, range, vs],
  )
  const query = trpc.statLab.summary.useQuery(input, { refetchInterval: pausedOnError(30 * 60_000) })
  const data = query.data
  const s = data?.stats

  const options = (catalogue.data?.assets ?? []).map((a) => ({
    value: a.key,
    label: a.label,
    group: CLASS_LABEL[a.klass] ?? a.klass,
  }))

  const labels = (data?.dates ?? []).map((d) =>
    range === '1Y' || range === '2Y' || range === '5Y' ? monthLabel(d) : dateLabel(d),
  )

  const lastRegime = [...(data?.regimes ?? [])].reverse().find((r) => r != null)

  const shared = {
    updatedAt: data?.updatedAt,
    stale: data?.stale,
    loading: query.isLoading,
    error: query.isError && !data,
    onRetry: () => query.refetch(),
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-12 gap-3 lg:h-full lg:grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)]">
      <GridCell index={0} span="col-span-12 lg:col-span-8" minH="min-h-0">
        <Panel
          title="Stat Lab"
          meta={
            <span className="flex flex-wrap items-center gap-2">
              <Select
                options={options.length ? options : [{ value: asset, label: asset }]}
                value={asset}
                onChange={setAsset}
                width={132}
                contentWidth={220}
                ghost
              />
              <Select
                options={[{ value: '', label: 'No benchmark' }, ...options]}
                value={vs}
                onChange={setVs}
                width={148}
                contentWidth={220}
                ghost
              />
              <SegmentedControl<Range>
                options={RANGES.map((r) => ({ value: r, label: r }))}
                value={range}
                onChange={setRange}
              />
              {lastRegime && (
                <Tag
                  tone={
                    lastRegime.label === 'trend' ? 'up' : lastRegime.label === 'shock' ? 'down' : 'neutral'
                  }
                >
                  {lastRegime.label}
                </Tag>
              )}
            </span>
          }
          {...shared}
          skeleton={<Skeleton className="h-24 w-full" />}
          className="flex-1"
          bodyClassName="p-0"
          bare
        >
          {s && data ? (
            <div className="grid grid-cols-2 gap-3 px-3 py-2 sm:grid-cols-4 lg:grid-cols-8">
              <StatCell className="px-0" label="Mean" value={pct(s.mean)} />
              <StatCell className="px-0" label="Vol" value={pct(s.vol)} />
              <StatCell className="px-0" label="Skew" value={s.skew.toFixed(2)} />
              <StatCell className="px-0" label="Kurt" value={s.kurt.toFixed(2)} />
              <StatCell className="px-0" label="Hurst" value={s.hurst.toFixed(2)} />
              <StatCell className="px-0" label="Half-life" value={s.halfLife == null ? '—' : s.halfLife.toFixed(1)} />
              <StatCell
                className="px-0"
                label="ADF t"
                value={data.adf.tStat.toFixed(2)}
                tone={data.adf.rejected.p5 ? 'up' : 'neutral'}
              />
              <StatCell className="px-0" label="ADF 5%" value={data.adf.critical.p5.toFixed(2)} />
            </div>
          ) : (
            <EmptyState message="Pick an asset" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={1} span="col-span-12 lg:col-span-4" minH="min-h-0">
        <Panel
          title={data?.ols ? `OLS  ${asset} ~ ${vs}` : 'OLS'}
          {...shared}
          skeleton={<Skeleton className="h-24 w-full" />}
          className="flex-1"
          bodyClassName="p-0"
          bare
        >
          {data?.ols ? (
            <div className="grid grid-cols-2 gap-3 px-3 py-2 sm:grid-cols-3">
              <StatCell className="px-0" label="Intercept" value={data.ols.intercept.toFixed(4)} />
              <StatCell className="px-0" label="Beta" value={data.ols.beta.toFixed(4)} />
              <StatCell className="px-0" label="R²" value={data.ols.r2.toFixed(3)} />
              <StatCell className="px-0" label="t(β)" value={data.ols.t[1]?.toFixed(2) ?? '—'} />
              <StatCell className="px-0" label="p(β)" value={data.ols.p[1]?.toFixed(3) ?? '—'} />
              <StatCell className="px-0" label="n" value={String(data.ols.n)} />
            </div>
          ) : (
            <EmptyState message="Choose a second asset to run OLS" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={2} span="col-span-12 lg:col-span-8" minH="min-h-[280px]" className="h-full">
        <Panel title="Price" {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1" bare>
          {data && data.closes.length > 1 ? (
            <LineChart
              series={[{ key: asset, color: CHART.accent, values: data.closes, area: true }]}
              xLabels={labels}
              className="min-h-0"
            />
          ) : (
            <EmptyState message="No series" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={3} span="col-span-12 lg:col-span-4" minH="min-h-[280px]" className="h-full">
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <Panel title="Return distribution" {...shared} skeleton={<Skeleton className="h-full w-full" />} className="min-h-0 flex-1" bare>
            {data ? (
              <BarChart data={data.histogram} signed={false} color={CHART.accent} showLabels={false} className="min-h-0" />
            ) : (
              <EmptyState message="No histogram" />
            )}
          </Panel>
          <Panel title="Rolling correlation 21" {...shared} skeleton={<Skeleton className="h-full w-full" />} className="min-h-0 flex-1" bare>
            {data?.rollingCorr && data.vsDates ? (
              <LineChart
                series={[
                  {
                    key: 'ρ',
                    color: CHART.isolate,
                    values: data.rollingCorr.filter((v): v is number => v != null),
                  },
                ]}
                xLabels={data.vsDates
                  .filter((_, i) => data.rollingCorr![i] != null)
                  .map((d) => dateLabel(d))}
                yFormat={(v) => v.toFixed(2)}
                anchorZero
                zeroLine
                className="min-h-0"
              />
            ) : (
              <EmptyState message="Choose a second asset for rolling ρ" />
            )}
          </Panel>
        </div>
      </GridCell>

      <GridCell index={4} span="col-span-12 lg:col-span-6" minH="min-h-[240px]" className="h-full">
        <Panel title="ACF" {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1" bare>
          {data ? (
            <BarChart
              data={data.acf.filter((d) => d.lag > 0).map((d) => ({ label: String(d.lag), value: d.value }))}
              signed
              showLabels
              maxLabels={20}
              className="min-h-0"
            />
          ) : (
            <EmptyState message="No ACF" />
          )}
        </Panel>
      </GridCell>

      <GridCell index={5} span="col-span-12 lg:col-span-6" minH="min-h-[240px]" className="h-full">
        <Panel title="PACF" {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1" bare>
          {data ? (
            <BarChart
              data={data.pacf.filter((d) => d.lag > 0).map((d) => ({ label: String(d.lag), value: d.value }))}
              signed
              showLabels
              maxLabels={20}
              className="min-h-0"
            />
          ) : (
            <EmptyState message="No PACF" />
          )}
        </Panel>
      </GridCell>
    </div>
  )
}
