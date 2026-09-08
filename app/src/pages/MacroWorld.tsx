import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { trpc } from '@/providers/trpc'
import { pausedOnError } from '@/components/macro/hooks'
import { EASE } from '@/components/macro/utils'
import Panel from '@/components/macro/Panel'
import Skeleton from '@/components/macro/Skeleton'
import DotGlobe, { type GlobeMarker } from '@/components/macro/primitives/DotGlobe'
import RegionFlag from '@/components/macro/primitives/RegionFlag'
import { StatCell } from '@/components/macro/primitives/StatCard'
import EmptyState from '@/components/macro/primitives/EmptyState'

/**
 * Marker positions, in degrees. Presentation config rather than live data,
 * same as NAV_SECTIONS in src/lib/nav.ts.
 *
 * Ids match the region codes the world router serves. The euro area sits on
 * central Germany — its economic centre of gravity, and far enough from the
 * French and Swiss markers to stay separately clickable at globe scale.
 */
const MARKETS: GlobeMarker[] = [
  { id: 'US', label: 'United States', lon: -98.5, lat: 39.5 },
  { id: 'CA', label: 'Canada', lon: -106.0, lat: 56.0 },
  { id: 'EU', label: 'Euro Area', lon: 12.5, lat: 51.5 },
  { id: 'FR', label: 'France', lon: 2.3, lat: 46.6 },
  { id: 'UK', label: 'United Kingdom', lon: -2.0, lat: 54.0 },
  { id: 'CH', label: 'Switzerland', lon: 8.2, lat: 46.8 },
  { id: 'CN', label: 'China', lon: 104.0, lat: 35.0 },
  { id: 'JP', label: 'Japan', lon: 138.2, lat: 36.5 },
  { id: 'AU', label: 'Australia', lon: 134.0, lat: -25.0 },
  { id: 'NZ', label: 'New Zealand', lon: 172.5, lat: -41.0 },
]

type Stat = { value: number } | null | undefined

const pct = (s: Stat) => (s ? `${s.value.toFixed(2)}%` : '—')

/**
 * Both the anchored card and the detail panel read the same region. They share
 * one query key so the second consumer is served from cache rather than
 * firing a duplicate request.
 */
function useRegion(code: string | null) {
  return trpc.world.region.useQuery(
    { region: code ?? '' },
    { refetchInterval: pausedOnError(60 * 60_000), enabled: code != null },
  )
}

function Section({ title, children }: { title: string; children: string }) {
  return (
    <div>
      <div className="text-section-label uppercase text-text-secondary">{title}</div>
      <p className="mt-1 text-body text-text-primary">{children}</p>
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-2 py-1.5">
      <span className="truncate text-[10px] font-semibold uppercase leading-[13px] tracking-[0.06em] text-text-secondary">
        {label}
      </span>
      <span className="tnum truncate text-value-sm text-text-primary">{value}</span>
    </div>
  )
}

/** The window that opens on the globe when a market is clicked. */
function MarketCard({ marker, onClose }: { marker: GlobeMarker; onClose: () => void }) {
  const { data, isLoading } = useRegion(marker.id)

  return (
    <div className="border border-border-strong bg-bg-panel">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <span className="flex min-w-0 items-center gap-1.5 truncate text-body-strong text-text-primary">
          <RegionFlag code={marker.id} className="h-[18px] w-[24px]" />
          <span className="truncate">{marker.label}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-5 w-5 shrink-0 items-center justify-center text-text-secondary transition-colors duration-100 hover:bg-bg-input hover:text-text-primary"
        >
          ×
        </button>
      </div>

      {isLoading || !data ? (
        <div className="p-3">
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (
        <>
          <p className="px-3 py-2 text-body text-text-secondary">{data.headline}</p>
          <div className="grid grid-cols-3 divide-x divide-border border-t border-border">
            <MiniStat label="Policy" value={pct(data.stats.policy)} />
            <MiniStat label="CPI" value={pct(data.stats.cpi)} />
            <MiniStat label="Unemp." value={pct(data.stats.unemployment)} />
          </div>
        </>
      )}
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-3 p-4">
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  )
}

/**
 * Full narrative for whichever market is selected on the globe.
 *
 * Only mounted once a market is picked (the globe owns the full panel until
 * then), so `code` is never null here — the "click a market" placeholder
 * lives on the globe side, not this one.
 *
 * Keyed by `code` inside AnimatePresence so every click — not just the first
 * — replays the slide: switching straight from one country to another still
 * exits the old content and enters the new one. Enter and exit run
 * concurrently (no `mode="wait"`): the new country's content must appear the
 * instant its query resolves, not stay withheld until the outgoing panel's
 * exit transition happens to finish.
 */
function DetailPanel({ code }: { code: string }) {
  const query = useRegion(code)
  const data = query.data

  return (
    <Panel title="Country Detail" className="flex-1" bodyClassName="relative p-0">
      <AnimatePresence initial={false}>
        <motion.div
          key={code}
          initial={{ opacity: 0, x: 32 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -32, position: 'absolute', inset: 0 }}
          transition={{ duration: 0.28, ease: EASE }}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          {query.isLoading ? (
            <DetailSkeleton />
          ) : query.isError && !data ? (
            <EmptyState message="Data unavailable" />
          ) : !data ? null : (
            <>
              <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-body-strong text-text-primary">
                <RegionFlag code={code} className="h-[24px] w-[32px]" />
                <span className="truncate">{data.headline}</span>
              </div>

              <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
                <StatCell label="Policy" value={pct(data.stats.policy)} />
                <StatCell label="CPI YoY" value={pct(data.stats.cpi)} />
                <StatCell label="Unemp." value={pct(data.stats.unemployment)} />
              </div>

              <div className="flex flex-col gap-4 p-4">
                <Section title="Macro regime">{data.regime}</Section>
                <Section title="Key drivers">{data.drivers}</Section>
                <Section title="Relative divergence">{data.divergence}</Section>
                <Section title="Main risks">{data.risks}</Section>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </Panel>
  )
}

/**
 * Macro regimes on a rotating globe sharing one detail panel.
 *
 * The globe owns the whole row until a market is clicked: the detail panel
 * isn't reserved dead space beside it, it slides in from the right and the
 * globe yields room for it. `layout` on the globe cell turns that width
 * change — driven entirely by the detail panel mounting/unmounting next to
 * it — into a smooth resize instead of an instant jump.
 */
export default function MacroWorld() {
  const [activeCode, setActiveCode] = useState<string | null>(null)

  return (
    <div className="flex min-h-0 flex-col gap-2 lg:h-full lg:flex-row">
      <motion.div
        layout
        transition={{ duration: 0.32, ease: EASE }}
        className="flex min-h-[560px] min-w-0 flex-col lg:h-full lg:min-h-0 lg:flex-1"
      >
        <Panel
          title="Global View"
          className="flex-1"
          bodyClassName="p-0"
          meta={
            <span className="text-mono-sm uppercase text-text-secondary">Drag to rotate</span>
          }
        >
          <DotGlobe
            markers={MARKETS}
            selected={activeCode}
            onSelect={setActiveCode}
            backdrop
            renderCard={(marker) => (
              <MarketCard marker={marker} onClose={() => setActiveCode(null)} />
            )}
          />
        </Panel>
      </motion.div>

      {/* popLayout: the exiting panel is pulled out of flow the instant it
          starts fading, so the globe's `layout` resize runs alongside the
          exit instead of waiting for it to finish — mirroring the entrance,
          where mounting claims the flex space immediately. */}
      <AnimatePresence mode="popLayout">
        {activeCode && (
          <motion.div
            key="detail"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.28, ease: EASE }}
            className="flex min-h-[560px] w-full flex-col overflow-hidden lg:h-full lg:min-h-0 lg:w-[460px] lg:shrink-0"
          >
            <DetailPanel code={activeCode} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
