import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { trpc } from '@/providers/trpc'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import StatCard from '@/components/macro/primitives/StatCard'
import LineChart from '@/components/macro/chart/LineChart'
import { CHART } from '@/components/macro/chart/palette'
import { dateLabel } from '@/components/macro/chart/format'
import { formatSigned } from '@/components/macro/utils'
import CotDrawer from '@/components/cot/CotDrawer'
import { CLASS_LABEL, type CotYears } from '@/components/cot/shared'

const YEAR_OPTS: { value: string; label: string }[] = [
  { value: '1', label: '1Y' },
  { value: '2', label: '2Y' },
  { value: '3', label: '3Y' },
  { value: '5', label: '5Y' },
]

export default function Cot() {
  const [years, setYears] = useLocalState<CotYears>('macro:cot:years', 5)
  const [contract, setContract] = useLocalState('macro:cot:contract', 'EUR')
  const query = trpc.positioning.cotOverview.useQuery(
    { years },
    { refetchInterval: pausedOnError(6 * 60 * 60_000) },
  )
  const data = query.data
  const row = data?.rows.find((r) => r.key === contract) ?? data?.rows[0] ?? null
  const activeKey = row?.key ?? contract

  const options = (data?.rows ?? []).map((r) => ({
    value: r.key,
    label: `${r.key} — ${r.label}`,
    group: CLASS_LABEL[r.klass] ?? r.klass,
  }))

  const reportDate = data?.reportDate ?? ''
  const dateCaption = reportDate
    ? new Date(`${reportDate}T12:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'

  const shared = {
    updatedAt: data?.updatedAt,
    stale: data?.stale,
    loading: query.isLoading && !data,
    error: query.isError && !data,
    onRetry: () => query.refetch(),
  }

  const evolution = row?.history ?? []

  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full lg:min-h-[560px]">
      <GridCell index={0} span="col-span-12" minH="min-h-0">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            bare
            label="Net long"
            value={row ? `${row.netLong.toFixed(1)}%` : '—'}
            caption={`Report ${dateCaption}`}
          />
          <StatCard
            bare
            label="Percentile"
            value={row ? String(row.percentile) : '—'}
            caption={row?.extreme ?? ''}
          />
          <StatCard
            bare
            label="Bias"
            value={row ? formatSigned(row.netBias, 2) : '—'}
            caption={row?.flow ?? ''}
          />
          <StatCard
            bare
            label="Z-score"
            value={row ? formatSigned(row.zScore, 2) : '—'}
            caption={row ? `OI ${row.oiTrend.toLowerCase()}` : ''}
          />
        </div>
      </GridCell>

      <GridCell index={1} span="col-span-12 lg:col-span-7" minH="min-h-[360px]">
        <Panel
          title={row ? `${row.key} — ${row.label}` : 'Positioning'}
          meta={
            <span className="flex items-center gap-2">
              <Select
                options={options.length ? options : [{ value: contract, label: contract }]}
                value={activeKey}
                onChange={setContract}
                width={180}
                contentWidth={280}
                searchable
                ghost
              />
              <SegmentedControl
                options={YEAR_OPTS}
                value={String(years)}
                onChange={(v) => setYears(Number(v) as CotYears)}
              />
            </span>
          }
          {...shared}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bare
        >
          <LineChart
            series={[
              {
                key: 'Long %',
                color: CHART.isolate,
                values: evolution.map((p) => p.netLong),
                area: true,
              },
              {
                key: 'Percentile',
                color: CHART.accent,
                values: evolution.map((p) => p.percentile ?? 50),
                dashed: true,
              },
            ]}
            xLabels={evolution.map((p) => dateLabel(p.date))}
            yFormat={(v) => v.toFixed(0)}
            valueFormat={(v) => v.toFixed(1)}
            zeroLine={false}
            endMarkers
            className="min-h-[280px]"
          />
        </Panel>
      </GridCell>

      <GridCell index={2} span="col-span-12 lg:col-span-5" minH="min-h-[360px]">
        <Panel title="Contract detail" className="flex-1" bodyClassName="p-0" {...shared} bare>
          {row ? (
            <CotDrawer row={row} reportDate={reportDate} embedded />
          ) : (
            <Skeleton className="h-full w-full" />
          )}
        </Panel>
      </GridCell>
    </div>
  )
}
