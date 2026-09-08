import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import GridCell from '@/components/macro/primitives/GridCell'
import SegmentedControl from '@/components/macro/primitives/SegmentedControl'
import { pausedOnError, useLocalState } from '@/components/macro/hooks'
import { entrance } from '@/components/macro/utils'
import VolHeatmap from '@/components/microstructure/VolHeatmap'
import NetworkGraph from '@/components/microstructure/NetworkGraph'
import AssetDrawer from '@/components/microstructure/AssetDrawer'
import {
  BAND_LABEL,
  CLASS_LABEL,
  bandTextColor,
  classColor,
  formatRho,
  formatUtc,
  rhoColor,
  type VolBand,
} from '@/components/microstructure/shared'

type BarSize = '1m' | '5m' | '15m'
type WindowDays = 7 | 10 | 14 | 20

const CLASS_ORDER = ['forex', 'equities', 'commodities', 'crypto']

function PulseSkeleton() {
  return (
    <div className="grid grid-cols-12 gap-3">
      <Skeleton className="col-span-12 h-16 lg:col-span-3" />
      <Skeleton className="col-span-12 h-16 lg:col-span-4" />
      <Skeleton className="col-span-12 h-16 lg:col-span-5" />
    </div>
  )
}

export default function Microstructure() {
  const [bars, setBars] = useLocalState<BarSize>('micro:bars', '1m')
  const [windowDays, setWindowDays] = useLocalState<WindowDays>('micro:window', 10)
  const [rhoFloor, setRhoFloor] = useLocalState<number>('micro:rho-floor', 0.3)
  const [showComove, setShowComove] = useLocalState<boolean>('micro:show-comove', true)
  const [showLeads, setShowLeads] = useLocalState<boolean>('micro:show-leads', true)

  const [classFilter, setClassFilter] = useState<string | null>(null)
  const [hoverKey, setHoverKey] = useState<string | null>(null)
  const [drawers, setDrawers] = useState<string[]>([])

  const assetsQuery = trpc.microstructure.assets.useQuery()
  const volQuery = trpc.microstructure.volRegime.useQuery(undefined, {
    refetchInterval: pausedOnError(6 * 60 * 60_000),
  })
  const networkQuery = trpc.microstructure.network.useQuery(
    { bars, windowDays },
    { refetchInterval: pausedOnError(15 * 60_000) },
  )

  const openAsset = (key: string) => {
    setDrawers((cur) => {
      const next = cur.filter((k) => k !== key)
      next.push(key)
      return next.slice(-3)
    })
  }
  const closeAsset = (key: string) => setDrawers((cur) => cur.filter((k) => k !== key))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawers((cur) => cur.slice(0, -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const vol = volQuery.data
  const network = networkQuery.data

  const filteredRows = useMemo(
    () => (vol?.rows ?? []).filter((r) => classFilter == null || r.klass === classFilter),
    [vol, classFilter],
  )

  /** Class chips from the assets present in the vol snapshot. */
  const classChips = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of vol?.rows ?? []) counts.set(r.klass, (counts.get(r.klass) ?? 0) + 1)
    return CLASS_ORDER.filter((k) => counts.has(k)).map((k) => ({ klass: k, n: counts.get(k)! }))
  }, [vol])

  const tightest = useMemo(() => {
    if (!network) return []
    const visible =
      classFilter == null
        ? null
        : new Set(network.nodes.filter((n) => n.klass === classFilter).map((n) => n.key))
    return network.links
      .filter((l) => visible == null || (visible.has(l.source) && visible.has(l.target)))
      .slice(0, 5)
  }, [network, classFilter])

  const labelOf = useMemo(() => {
    const map = new Map<string, string>()
    for (const a of assetsQuery.data?.assets ?? []) map.set(a.key, a.label)
    return (key: string) => map.get(key) ?? key
  }, [assetsQuery.data])

  const drawerAssets = useMemo(
    () =>
      drawers.map((key) => {
        const row = vol?.rows.find((r) => r.key === key) ?? null
        return {
          key,
          label: labelOf(key),
          klass: row?.klass ?? network?.nodes.find((n) => n.key === key)?.klass ?? 'forex',
          cone: vol?.cones[key] ?? null,
          links: (network?.links ?? []).filter((l) => l.source === key || l.target === key),
          leadsIn: (network?.leads ?? []).filter((l) => l.target === key),
          leadsOut: (network?.leads ?? []).filter((l) => l.source === key),
        }
      }),
    [drawers, vol, network, labelOf],
  )

  const networkMeta = network ? (
    <span className="text-mono-sm text-text-disabled">
      {network.bars} bars · {network.windowDays}d · {network.links.length} links ·{' '}
      {network.leads.length} leads
    </span>
  ) : null

  return (
    <div className="flex flex-col gap-3 xl:h-full xl:min-h-0">
      {/* Pulse strip */}
      {volQuery.isLoading && !vol ? (
        <PulseSkeleton />
      ) : vol ? (
        <motion.div {...entrance(0)} className="grid shrink-0 grid-cols-12 gap-3">
          {/* Regime */}
          <div className="ui-card col-span-12 flex items-center gap-4 px-4 py-2.5 lg:col-span-3">
            <div>
              <div className="text-section-label text-text-secondary">Regime</div>
              <div
                className="text-lg font-bold uppercase leading-tight tracking-wide"
                style={{ color: bandTextColor(vol.dominantBand as VolBand) }}
              >
                {BAND_LABEL[vol.dominantBand as VolBand]}
              </div>
            </div>
            <div className="ml-auto text-right">
              <div className="tnum text-mono-sm">
                <span className="text-down">{vol.pctExtended}% stretched</span>
                <span className="text-text-disabled"> · </span>
                <span style={{ color: '#66B2FF' }}>{vol.pctCompressed}% compressed</span>
              </div>
              <div className="tnum text-mono-sm text-text-disabled">
                {vol.cellCount} cells · {vol.assetCount} assets
              </div>
            </div>
          </div>

          {/* Class filter chips */}
          <div className="ui-card col-span-12 flex flex-wrap items-center gap-1.5 px-4 py-2.5 lg:col-span-4">
            {classChips.map(({ klass, n }) => {
              const active = classFilter === klass
              return (
                <button
                  key={klass}
                  type="button"
                  onClick={() => setClassFilter((cur) => (cur === klass ? null : klass))}
                  className={cn(
                    'flex h-6 items-center gap-1.5 rounded-md border px-2 text-mono-sm transition-colors duration-150',
                    active
                      ? 'border-border-strong text-text-primary'
                      : 'border-transparent text-text-secondary hover:text-text-primary',
                  )}
                  style={active ? { background: `${classColor(klass)}22` } : undefined}
                >
                  <span className="h-2 w-2" style={{ background: classColor(klass) }} />
                  {CLASS_LABEL[klass] ?? klass.toUpperCase()}
                  <span className="tnum text-text-disabled">{n}</span>
                </button>
              )
            })}
            {classFilter != null && (
              <button
                type="button"
                onClick={() => setClassFilter(null)}
                className="h-6 px-2 text-mono-sm uppercase text-accent transition-colors duration-100 hover:text-accent-hover"
              >
                show all
              </button>
            )}
          </div>

          {/* Tightest links */}
          <div className="ui-card col-span-12 px-4 py-2 lg:col-span-5">
            <div className="text-section-label mb-1 text-text-secondary">Tightest links</div>
            {networkQuery.isLoading && !network ? (
              <Skeleton className="h-4 w-2/3" />
            ) : tightest.length === 0 ? (
              <p className="text-mono-sm text-text-disabled">—</p>
            ) : (
              <ul className="flex flex-wrap gap-x-4 gap-y-0.5">
                {tightest.map((l) => (
                  <li key={`${l.source}:${l.target}`}>
                    <button
                      type="button"
                      onClick={() => openAsset(l.target)}
                      onMouseEnter={() => setHoverKey(l.target)}
                      onMouseLeave={() => setHoverKey(null)}
                      className="flex items-baseline gap-1.5 text-mono-sm transition-colors duration-100 hover:text-text-primary"
                    >
                      <span className="text-text-secondary">
                        {l.source} ~ {l.target}
                      </span>
                      <span className="tnum font-semibold" style={{ color: rhoColor(l.rho) }}>
                        {formatRho(l.rho)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </motion.div>
      ) : null}

      {/* Body */}
      <div className="grid grid-cols-12 gap-3 xl:min-h-0 xl:flex-1">
        <GridCell index={1} span="col-span-12 xl:col-span-7" minH="min-h-[480px]">
          <Panel
            title="Vol regime"
            className="flex-1"
            bodyClassName="flex flex-col gap-0 p-0"
            updatedAt={vol?.updatedAt}
            stale={vol?.stale}
            loading={volQuery.isLoading && !vol}
            skeleton={
              <div className="flex flex-col gap-1.5 p-4">
                {Array.from({ length: 14 }).map((_, i) => (
                  <Skeleton key={i} className="h-6 w-full" />
                ))}
              </div>
            }
            error={volQuery.isError && !vol}
            onRetry={() => volQuery.refetch()}
          >
            <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-1.5">
              <span className="text-section-label text-text-secondary">Bars</span>
              <SegmentedControl
                className="shrink-0"
                options={[
                  { value: '1m', label: '1m' },
                  { value: '5m', label: '5m' },
                  { value: '15m', label: '15m' },
                ]}
                value={bars}
                onChange={setBars}
              />
              <span className="text-section-label text-text-secondary">Window</span>
              <SegmentedControl
                className="shrink-0"
                options={[
                  { value: 7, label: '7D' },
                  { value: 10, label: '10D' },
                  { value: 14, label: '14D' },
                  { value: 20, label: '20D' },
                ]}
                value={windowDays}
                onChange={setWindowDays}
              />
              {network && (
                <span
                  className="tnum ml-auto text-mono-sm text-text-disabled"
                  title="Network computed at"
                >
                  net {formatUtc(network.updatedAt) ?? '—'} UTC
                </span>
              )}
            </div>
            <VolHeatmap
              rows={filteredRows}
              hoverKey={hoverKey}
              onHover={setHoverKey}
              onOpen={openAsset}
            />
          </Panel>
        </GridCell>

        <GridCell index={2} span="col-span-12 xl:col-span-5" minH="min-h-[480px]">
          <Panel
            title="Cross-asset network"
            className="flex-1"
            bodyClassName="flex flex-col gap-0 p-0"
            updatedAt={network?.updatedAt}
            stale={network?.stale}
            loading={networkQuery.isLoading && !network}
            skeleton={<Skeleton className="h-full min-h-[400px] w-full" />}
            error={networkQuery.isError && !network}
            onRetry={() => networkQuery.refetch()}
          >
            {network && (
              <>
                <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-3 py-1.5">
                  {networkMeta}
                  <button
                    type="button"
                    onClick={() => setShowComove((v) => !v)}
                    className={cn(
                      'h-6 shrink-0 px-2 text-mono-sm uppercase transition-colors duration-100',
                      showComove ? 'bg-bg-input text-text-primary' : 'text-text-disabled',
                    )}
                  >
                    co-move
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLeads((v) => !v)}
                    className={cn(
                      'h-6 shrink-0 px-2 text-mono-sm uppercase transition-colors duration-100',
                      showLeads ? 'bg-bg-input text-text-primary' : 'text-text-disabled',
                    )}
                  >
                    lead-lag
                  </button>
                  <SegmentedControl
                    className="shrink-0"
                    options={[
                      { value: 0.3, label: 'ρ.30' },
                      { value: 0.45, label: '.45' },
                      { value: 0.6, label: '.60' },
                      { value: 0.75, label: '.75' },
                    ]}
                    value={rhoFloor}
                    onChange={setRhoFloor}
                  />
                </div>
                <NetworkGraph
                  data={network}
                  rhoFloor={rhoFloor}
                  showComove={showComove}
                  showLeads={showLeads}
                  classFilter={classFilter}
                  hoverKey={hoverKey}
                  onHover={setHoverKey}
                  onOpen={openAsset}
                />
              </>
            )}
          </Panel>
        </GridCell>
      </div>

      {/* Drawers — fixed right rail, up to three side by side. */}
      {drawerAssets.length > 0 && (
        <div className="fixed bottom-0 right-0 top-[80px] z-40 flex shadow-[-8px_0_24px_rgba(0,0,0,0.5)]">
          {drawerAssets.map((asset) => (
            <AssetDrawer
              key={asset.key}
              asset={asset}
              onClose={() => closeAsset(asset.key)}
              onOpen={openAsset}
            />
          ))}
        </div>
      )}
    </div>
  )
}
