import { motion } from 'framer-motion'
import { pausedOnError } from '@/components/macro/hooks'
import { ExternalLink } from 'lucide-react'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import Tag from '@/components/macro/primitives/Tag'
import EmptyState from '@/components/macro/primitives/EmptyState'
import Sparkline from '@/components/macro/chart/Sparkline'
import { CHART } from '@/components/macro/chart/palette'

type Market = {
  id: string
  question: string
  probability: number
  url: string
  volume24h: number
  history: { date: string; value: number }[]
  changePct: number
}

function RadarSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 9 }).map((_, i) => (
        <Skeleton key={i} className="h-40 w-full" />
      ))}
    </div>
  )
}

function MarketCard({ market, index }: { market: Market; index: number }) {
  const up = market.changePct >= 0
  return (
    <motion.a
      href={market.url}
      target="_blank"
      rel="noopener noreferrer"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.05, 0.4), ease: 'easeOut' }}
      className="ui-card flex flex-col p-3 transition-colors duration-150 hover:border-border-strong"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="line-clamp-2 min-w-0 flex-1 text-body text-text-primary">
          {market.question}
          <ExternalLink
            size={11}
            strokeWidth={1.5}
            className="ml-1 inline-block shrink-0 text-text-muted"
          />
        </span>
        <span className="tnum shrink-0 text-value-lg text-text-primary">
          {market.probability.toFixed(0)}%
        </span>
      </div>

      <div className="mt-3 min-h-0 flex-1">
        {market.history.length > 1 ? (
          <Sparkline
            data={market.history.map((h) => ({ label: h.date, value: h.value }))}
            color={up ? CHART.up : CHART.down}
            format={(v) => `${v.toFixed(1)}%`}
            className="h-14"
          />
        ) : (
          <div className="flex h-14 items-center text-mono-sm text-text-muted">
            No price history published
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
        <span className="text-mono-sm uppercase text-text-secondary">
          {market.history.length > 1 ? '30d change' : '24h change'}
        </span>
        <span className={cn('tnum text-value-sm', up ? 'text-up' : 'text-down')}>
          {up ? '+' : ''}
          {market.changePct.toFixed(1)}%
        </span>
      </div>
    </motion.a>
  )
}

/**
 * Macro odds from prediction markets.
 *
 * Polymarket is the source when reachable; the server falls back to Kalshi
 * otherwise, and the header tag shows which one produced the numbers.
 */
export default function PolymarketRadar() {
  const query = trpc.predictions.radar.useQuery(undefined, { refetchInterval: pausedOnError(10 * 60_000) })
  const markets = (query.data?.markets ?? []) as Market[]

  const meta = (
    <span className="flex items-center gap-2">
      {query.data && (
        <Tag tone={query.data.source === 'polymarket' ? 'accent' : 'warn'}>
          {query.data.source === 'polymarket' ? 'Polymarket' : 'Kalshi fallback'}
        </Tag>
      )}
    </span>
  )

  return (
    <div className="grid grid-cols-12 gap-3 lg:h-full">
      <GridCell index={0} span="col-span-12" minH="min-h-[560px]">
        <Panel
          title="Prediction Radar"
          meta={meta}
          updatedAt={query.data?.updatedAt}
          stale={query.data?.stale}
          loading={query.isLoading}
          skeleton={<RadarSkeleton />}
          error={query.isError && !query.data}
          onRetry={() => query.refetch()}
          className="flex-1"
        >
          {markets.length === 0 ? (
            <EmptyState message="No macro markets available right now." />
          ) : (
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {markets.map((m, i) => (
                <MarketCard key={m.id} market={m} index={i} />
              ))}
            </div>
          )}
        </Panel>
      </GridCell>
    </div>
  )
}
