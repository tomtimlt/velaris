import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { trpc } from '@/providers/trpc'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Select from '@/components/macro/primitives/Select'
import Tag from '@/components/macro/primitives/Tag'
import StatCard from '@/components/macro/primitives/StatCard'
import ArrowMark, { type ArrowDir } from '@/components/macro/primitives/ArrowMark'
import LineChart from '@/components/macro/chart/LineChart'
import { CHART } from '@/components/macro/chart/palette'
import { dateLabel } from '@/components/macro/chart/format'
import { formatSigned } from '@/components/macro/utils'

const METHOD_TITLE: Record<string, string> = {
  myfxbook: 'MyFXBook community outlook — long/short lots of connected retail accounts',
  'cot-momentum':
    '60% CFTC leg positioning, 40% 20-session price momentum scaled by realised volatility',
}

function dirOf(value: number, band: number): ArrowDir {
  if (value > band) return 'up'
  if (value < -band) return 'down'
  return 'flat'
}

export default function Dmx() {
  const [pair, setPair] = useLocalState('macro:dmx:pair', 'AUDCHF')
  const contracts = trpc.positioning.contracts.useQuery()
  const query = trpc.positioning.dmx.useQuery({ pair }, { refetchInterval: pausedOnError(15 * 60_000) })

  const options = (contracts.data?.dmx ?? [pair]).map((p) => ({ value: p, label: p }))
  const data = query.data

  const method = data?.method ?? 'myfxbook'
  const bias = data ? data.positioningBias - 50 : 0
  const mom = data ? data.momentum : 0
  const biasDir = data ? dirOf(bias, 2) : 'flat'
  const momDir = data ? dirOf(mom, 0.05) : 'flat'

  const meta = (
    <span className="flex items-center gap-2">
      <Tag tone="neutral" title={METHOD_TITLE[method]}>
        {method === 'myfxbook' ? 'MyFXBook' : 'COT + momentum'}
      </Tag>
      <Select
        options={options}
        value={pair}
        onChange={setPair}
        width={132}
        contentWidth={240}
        searchable
        ghost
      />
    </span>
  )

  const shared = {
    updatedAt: data?.updatedAt,
    stale: data?.stale,
    loading: query.isLoading,
    error: query.isError && !data,
    onRetry: () => query.refetch(),
  }

  const evolution = data?.evolution ?? []

  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full lg:min-h-[560px]">
      <GridCell index={0} span="col-span-12" minH="min-h-0">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            bare
            label="Net Bias"
            value={
              <span
                className={
                  biasDir === 'up' ? 'text-up' : biasDir === 'down' ? 'text-down' : undefined
                }
              >
                {data ? formatSigned(bias, 1) : '—'}
              </span>
            }
            caption={method === 'myfxbook' ? 'MyFXBook retail, centred on 50' : 'COT legs, centred on 50'}
            trailing={data ? <ArrowMark dir={biasDir} size={16} /> : undefined}
          />
          <StatCard
            bare
            label="Momentum"
            value={
              <span
                className={
                  momDir === 'up' ? 'text-up' : momDir === 'down' ? 'text-down' : undefined
                }
              >
                {data ? `${formatSigned(mom * 100, 0)}%` : '—'}
              </span>
            }
            caption="20 sessions, vol-scaled"
            trailing={data ? <ArrowMark dir={momDir} size={16} /> : undefined}
          />
          <StatCard
            bare
            label="Long"
            value={<span className="text-up">{data ? `${data.long.toFixed(0)}%` : '—'}</span>}
            caption={method === 'myfxbook' ? 'Retail long share' : 'Composite direction'}
          />
          <StatCard
            bare
            label="Short"
            value={<span className="text-down">{data ? `${data.short.toFixed(0)}%` : '—'}</span>}
            caption="100 − long"
          />
        </div>
      </GridCell>

      {method === 'myfxbook' && data && (data.longLots != null || data.longPositions != null) && (
        <GridCell index={1} span="col-span-12" minH="min-h-0">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              bare
              label="Long lots"
              value={data.longLots?.toLocaleString('en-US', { maximumFractionDigits: 0 }) ?? '—'}
              caption="MyFXBook connected accounts"
            />
            <StatCard
              bare
              label="Short lots"
              value={data.shortLots?.toLocaleString('en-US', { maximumFractionDigits: 0 }) ?? '—'}
              caption="Retail short volume"
            />
            <StatCard
              bare
              label="Long positions"
              value={data.longPositions?.toLocaleString('en-US') ?? '—'}
              caption="Open long accounts"
            />
            <StatCard
              bare
              label="Short positions"
              value={data.shortPositions?.toLocaleString('en-US') ?? '—'}
              caption="Open short accounts"
            />
          </div>
        </GridCell>
      )}

      <GridCell index={2} span="col-span-12" minH="min-h-[420px]">
        <Panel
          title="Direction"
          meta={meta}
          {...shared}
          skeleton={<Skeleton className="h-full w-full" />}
          className="flex-1"
          bare
        >
          <LineChart
            series={[
              { key: 'Short', color: CHART.down, values: evolution.map((p) => p.short), area: true },
              { key: 'Long', color: CHART.up, values: evolution.map((p) => p.long), area: true },
            ]}
            xLabels={evolution.map((p) => dateLabel(p.date))}
            yFormat={(v) => `${v.toFixed(0)}%`}
            valueFormat={(v) => `${v.toFixed(1)}%`}
            zeroLine={false}
            endMarkers
            className="min-h-[300px]"
          />
        </Panel>
      </GridCell>
    </div>
  )
}
