import Panel from '../Panel'
import Skeleton from '../Skeleton'
import GridCell from '../primitives/GridCell'
import Select from '../primitives/Select'
import Tag from '../primitives/Tag'
import { SplitColumns } from '../primitives/Bars'
import LineChart from '../chart/LineChart'
import { CHART } from '../chart/palette'
import { dateLabel } from '../chart/format'

export interface PositioningDetailProps {
  title: string
  /** Options for the instrument selector. */
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
  data:
    | {
        long: number
        short: number
        evolution: { date: string; long: number; short: number }[]
        updatedAt?: number
        stale?: boolean
      }
    | undefined
  loading: boolean
  error: boolean
  onRetry: () => void
  /** Shown beside the selector to explain how the numbers are produced. */
  methodTag?: string
  methodTitle?: string
  /** Caption under the direction columns, e.g. the report date. */
  caption?: string
}

/**
 * Shared layout for the COT and DMX detail pages: current long/short split on
 * the left, its history on the right.
 */
export default function PositioningDetail({
  title,
  options,
  value,
  onChange,
  data,
  loading,
  error,
  onRetry,
  methodTag,
  methodTitle,
  caption,
}: PositioningDetailProps) {
  const evolution = data?.evolution ?? []

  const meta = (
    <span className="flex items-center gap-2">
      {methodTag && (
        <Tag tone="neutral" title={methodTitle}>
          {methodTag}
        </Tag>
      )}
      <Select options={options} value={value} onChange={onChange} width={116} contentWidth={200} />
    </span>
  )

  const shared = {
    updatedAt: data?.updatedAt,
    stale: data?.stale,
    loading,
    error,
    onRetry,
  }

  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full lg:min-h-[520px]">
      <GridCell index={0} span="col-span-12 lg:col-span-5" minH="min-h-[420px]">
        <Panel title={title} meta={meta} {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1">
          <SplitColumns short={data?.short ?? 0} long={data?.long ?? 0} />
          {caption && (
            <div className="mt-3 border-t border-border pt-2 text-mono-sm text-text-secondary">
              {caption}
            </div>
          )}
        </Panel>
      </GridCell>

      <GridCell index={1} span="col-span-12 lg:col-span-7" minH="min-h-[420px]">
        <Panel title="Evolution" {...shared} skeleton={<Skeleton className="h-full w-full" />} className="flex-1">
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
