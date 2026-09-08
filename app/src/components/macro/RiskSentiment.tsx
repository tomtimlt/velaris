import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from './Panel'
import Skeleton from './Skeleton'
import { useFlash, useMeasure } from './utils'
import { pausedOnError, useAnimatedNumber } from './hooks'
import Sparkline from './chart/Sparkline'
import { CHART } from './chart/palette'

type Component = { name: string; score: number; detail: string }

/** Short labels for the component strip. */
const SHORT_LABELS: Record<string, string> = {
  'S&P 500 momentum': 'SPX',
  'VIX level': 'VIX',
  'VIX change': 'VIX 1D',
  'Dollar (DXY)': 'DXY',
  'Yen demand': 'JPY',
  'Gold demand': 'GOLD',
  'Risk FX basket': 'FX BASKET',
}

function zoneOf(score: number): { label: string; color: string } {
  if (score <= 34) return { label: 'RISK OFF', color: 'text-down' }
  if (score <= 64) return { label: 'NEUTRAL', color: 'text-text-primary' }
  return { label: 'RISK ON', color: 'text-up' }
}

function ComponentStat({ component }: { component: Component }) {
  const flash = useFlash(component.detail)
  const sign = component.detail.trim().startsWith('+')
    ? 'up'
    : component.detail.trim().startsWith('-')
      ? 'down'
      : null
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5 px-2">
      <span className="text-mono-sm uppercase text-text-secondary">
        {SHORT_LABELS[component.name] ?? component.name}
      </span>
      <span
        className={cn(
          'tnum px-1 text-value-sm',
          sign === 'up' ? 'text-up' : sign === 'down' ? 'text-down' : 'text-text-primary',
          flash && (sign === 'up' ? 'bg-up-dim' : sign === 'down' ? 'bg-down-dim' : 'bg-bg-input'),
        )}
      >
        {component.detail}
      </span>
    </div>
  )
}

function RiskSkeleton() {
  return (
    <div className="flex flex-col items-center">
      <Skeleton className="h-9 w-20" />
      <Skeleton className="mt-1 h-3.5 w-16" />
      <Skeleton className="mt-5 h-3 w-full" />
      <Skeleton className="mt-1.5 h-3.5 w-full" />
      <Skeleton className="mt-4 h-16 w-full" />
      <Skeleton className="mt-4 h-9 w-full" />
    </div>
  )
}

/** RISK SENTIMENT panel. Data: trpc.market.riskSentiment (60s). */
export default function RiskSentiment({ className }: { className?: string }) {
  const query = trpc.market.riskSentiment.useQuery(undefined, { refetchInterval: pausedOnError(60_000) })
  const display = useAnimatedNumber(query.data?.score)
  const zone = zoneOf(display)

  const [gaugeRef, { width: gaugeWidth }] = useMeasure<HTMLDivElement>()
  const markerX = (display / 100) * Math.max(gaugeWidth, 0) - 2

  return (
    <Panel
      title="Risk Sentiment"
      updatedAt={query.data?.updatedAt}
      stale={query.data?.stale}
      loading={query.isLoading}
      skeleton={<RiskSkeleton />}
      error={query.isError && !query.data}
      onRetry={() => query.refetch()}
      className={className}
    >
      {/* Score readout */}
      <div className="flex flex-col items-center">
        <span className={cn('tnum text-[40px] font-semibold leading-[44px]', zone.color)}>
          {display}
        </span>
        <span className={cn('mt-0.5 text-section-label uppercase', zone.color)}>{zone.label}</span>
      </div>

      {/* Gauge track — functional gradient down → warn → up */}
      <div ref={gaugeRef} className="relative mt-4 h-3 w-full">
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(90deg, ${CHART.down} 0%, ${CHART.warn} 50%, ${CHART.up} 100%)`,
          }}
        />
        <span className="absolute -top-0.5 h-4 w-px bg-border-strong" style={{ left: '35%' }} />
        <span className="absolute -top-0.5 h-4 w-px bg-border-strong" style={{ left: '65%' }} />
        {gaugeWidth > 0 && (
          <div
            className="absolute -top-1 left-0 h-5 w-1 border border-border-strong bg-white"
            style={{ transform: `translateX(${markerX}px)` }}
          />
        )}
      </div>

      {/* Zone scale */}
      <div className="tnum mt-1.5 flex w-full justify-between text-mono-sm text-text-secondary">
        <span>0 RISK OFF</span>
        <span>50 NEUTRAL</span>
        <span>100 RISK ON</span>
      </div>

      {/* 30d history */}
      <div className="mt-4">
        <Sparkline
          data={(query.data?.spark ?? []).map((p) => ({ label: p.date, value: p.value }))}
          baseline={50}
          format={(v) => v.toFixed(0)}
        />
      </div>

      {/* Component strip */}
      <div className="mt-4 flex divide-x divide-border border-t border-border pt-3">
        {query.data?.components.map((c) => <ComponentStat key={c.name} component={c} />)}
      </div>
    </Panel>
  )
}
