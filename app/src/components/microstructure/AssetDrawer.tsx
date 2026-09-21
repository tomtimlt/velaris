import { useId, useMemo } from 'react'
import { X } from 'lucide-react'
import { HoverCapture, HoverCrosshair, HoverXClip } from '@/components/macro/chart/ChartFrame'
import { squareMarker } from '@/components/macro/chart/path'
import { createPlot, floatIndexAt, lerpAt } from '@/components/macro/chart/scale'
import { useHoverIndex } from '@/components/macro/chart/useHoverIndex'
import {
  BAND_LABEL,
  bandTextColor,
  classColor,
  classLabel,
  formatRho,
  rhoColor,
  type NetworkLead,
  type NetworkLink,
  type VolCone,
} from './shared'

interface DrawerAsset {
  key: string
  label: string
  klass: string
  cone: VolCone | null
  links: NetworkLink[]
  leadsIn: NetworkLead[]
  leadsOut: NetworkLead[]
}

interface AssetDrawerProps {
  asset: DrawerAsset
  onClose: () => void
  onOpen: (key: string) => void
}

const CONE_W = 320
const CONE_H = 190
const PAD_L = 30
const PAD_R = 8
const PAD_T = 10
const PAD_B = 20

function VolConeChart({ cone }: { cone: VolCone }) {
  const uid = useId().replace(/:/g, '')
  const hs = cone.horizons
  const n = hs.length
  const yMax = Math.max(...hs.map((h) => h.p90), 1) * 1.15
  const pad = { left: PAD_L, right: PAD_R, top: PAD_T, bottom: PAD_B }
  const plot = createPlot(CONE_W, CONE_H, Math.max(n, 2), { min: 0, max: yMax }, pad)
  const hover = useHoverIndex(plot)
  const follow = hover.index != null
  const t = follow ? floatIndexAt(hover.mouseX - pad.left, plot.plotW, n) : 0
  const medTip = follow ? lerpAt(hs.map((h) => h.p50), t) : 0
  const followHover = { ...hover, freeX: true }

  const xAt = plot.x
  const yAt = plot.y

  const bandPath = (pick: 'lo' | 'hi', loKey: 'p10' | 'p25' | 'p50' | 'p75', hiKey: 'p25' | 'p50' | 'p75' | 'p90') => {
    void pick
    const top = hs.map((h, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(h[hiKey]).toFixed(1)}`)
    const bottom = hs.map((_, i) => `L${xAt(hs.length - 1 - i).toFixed(1)},${yAt(hs[hs.length - 1 - i][loKey]).toFixed(1)}`)
    return [...top, ...bottom, 'Z'].join(' ')
  }

  const medianLine = hs
    .map((h, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(h.p50).toFixed(1)}`)
    .join(' ')

  const yTicks = [0, yMax / 2, yMax].map((v) => Math.round(v / 5) * 5)

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${CONE_W} ${CONE_H}`} className="w-full">
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={PAD_L} x2={CONE_W - PAD_R} y1={yAt(t)} y2={yAt(t)} stroke="#232329" strokeWidth={1} />
            <text x={PAD_L - 5} y={yAt(t) + 3} textAnchor="end" fontSize={9} fill="#85859A" className="tnum">
              {t}
            </text>
          </g>
        ))}

        <defs>
          <HoverXClip id={`${uid}-hover-clip`} plot={plot} mouseX={hover.mouseX} active={follow} />
        </defs>
        <g clipPath={follow ? `url(#${uid}-hover-clip)` : undefined}>
          <path d={bandPath('hi', 'p75', 'p90')} fill="rgb(var(--down) / 0.10)" />
          <path d={bandPath('hi', 'p50', 'p75')} fill="rgba(255,255,255,0.05)" />
          <path d={bandPath('hi', 'p25', 'p50')} fill="rgba(255,255,255,0.08)" />
          <path d={bandPath('hi', 'p10', 'p25')} fill="rgba(51,153,255,0.12)" />
          <path d={medianLine} fill="none" stroke="#EDEDF2" strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
          {hs.map((h, i) => (
            <g key={h.h}>
              <line
                x1={xAt(i) - 5}
                x2={xAt(i) + 5}
                y1={yAt(h.current)}
                y2={yAt(h.current)}
                stroke={bandTextColor(h.band)}
                strokeWidth={3}
                strokeLinecap="square"
              />
              <text
                x={xAt(i) + 9}
                y={yAt(h.current) + 3}
                fontSize={9}
                fill={bandTextColor(h.band)}
                className="tnum"
              >
                {h.current.toFixed(1)}
              </text>
            </g>
          ))}
        </g>

        {hs.map((h, i) => (
          <text
            key={h.h}
            x={xAt(i)}
            y={CONE_H - 6}
            textAnchor="middle"
            fontSize={10}
            fill={hover.index === i ? '#EDEDF2' : '#85859A'}
          >
            {h.h}d
          </text>
        ))}
        {follow && <rect {...squareMarker(hover.mouseX, yAt(medTip), 5)} fill="#EDEDF2" />}
        <HoverCrosshair plot={plot} hover={followHover} />
        <HoverCapture plot={plot} hover={hover} />
      </svg>

      <div className="mt-2 space-y-1 pt-2">
        {hs.map((h, i) => (
          <div
            key={h.h}
            className="flex items-baseline gap-2 text-mono-sm"
            style={{ color: hover.index === i ? '#EDEDF2' : undefined }}
          >
            <span className="w-8 text-text-secondary">{h.h}d</span>
            <span className="tnum text-text-primary">{h.current.toFixed(1)}%</span>
            <span className="tnum" style={{ color: bandTextColor(h.band) }}>
              p{h.pct} · {BAND_LABEL[h.band]}
            </span>
            <span className="tnum ml-auto text-text-disabled">
              p10 {h.p10.toFixed(0)} / p50 {h.p50.toFixed(0)} / p90 {h.p90.toFixed(0)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AssetDrawer({ asset, onClose, onOpen }: AssetDrawerProps) {
  const neighbors = useMemo(
    () => asset.links.slice().sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho)),
    [asset.links],
  )

  return (
    <aside className="ui-glass-soft flex h-full w-[320px] shrink-0 flex-col">
      <header className="flex items-center gap-2 px-3 py-2.5">
        <span className="h-2.5 w-2.5 shrink-0" style={{ background: classColor(asset.klass) }} />
        <span className="text-label-sm text-text-primary">{asset.key}</span>
        <span className="text-mono-sm text-text-disabled">{classLabel(asset.klass)}</span>
        <span className="truncate text-mono-sm text-text-muted">{asset.label}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="ml-auto rounded-none p-1 text-text-secondary transition-colors duration-100 hover:text-text-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {asset.cone ? (
          <>
            <p className="text-mono-sm text-text-disabled">
              {asset.cone.from} → {asset.cone.to} · {asset.cone.samples} bars
            </p>
            <section>
              <h3 className="text-section-label mb-2 text-text-secondary">Vol cone</h3>
              <VolConeChart cone={asset.cone} />
            </section>
          </>
        ) : (
          <p className="text-mono-sm text-text-disabled">Pas d'historique de volatilité.</p>
        )}

        <section>
          <h3 className="text-section-label mb-2 text-text-secondary">
            Bouge avec ({neighbors.length})
          </h3>
          {neighbors.length === 0 ? (
            <p className="text-mono-sm text-text-disabled">Aucun voisin de co-mouvement.</p>
          ) : (
            <ul className="flex flex-col">
              {neighbors.map((l) => {
                const other = l.source === asset.key ? l.target : l.source
                return (
                  <li key={other}>
                    <button
                      type="button"
                      onClick={() => onOpen(other)}
                      className="flex w-full items-center gap-2 py-1.5 text-left transition-colors duration-100 hover:bg-bg-panel-raised/60"
                    >
                      <span className="h-2 w-2 shrink-0" style={{ background: rhoColor(l.rho) }} />
                      <span className="text-label-sm text-text-primary">{other}</span>
                      {l.backbone && (
                        <span className="text-mono-sm uppercase text-text-disabled">backbone</span>
                      )}
                      <span className="tnum ml-auto text-value-sm" style={{ color: rhoColor(l.rho) }}>
                        {formatRho(l.rho)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-section-label mb-2 text-text-secondary">
            Leading this asset ({asset.leadsIn.length})
          </h3>
          {asset.leadsIn.length === 0 ? (
            <p className="text-mono-sm text-text-disabled">Aucune arête entrante.</p>
          ) : (
            <ul className="flex flex-col">
              {asset.leadsIn.map((l) => (
                <li key={l.source}>
                  <button
                    type="button"
                    onClick={() => onOpen(l.source)}
                    className="flex w-full items-center gap-2 py-1.5 text-left transition-colors duration-100 hover:bg-bg-panel-raised/60"
                    title={`ρ ${l.rho.toFixed(2)}`}
                  >
                    <span className="h-2 w-2 shrink-0" style={{ background: rhoColor(l.corr) }} />
                    <span className="text-label-sm text-text-primary">{l.source}</span>
                    <span className="text-mono-sm text-text-disabled">→ {l.lagMin}m</span>
                    <span className="tnum ml-auto text-value-sm" style={{ color: rhoColor(l.corr) }}>
                      {formatRho(l.corr)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-section-label mb-2 text-text-secondary">
            Led by this asset ({asset.leadsOut.length})
          </h3>
          {asset.leadsOut.length === 0 ? (
            <p className="text-mono-sm text-text-disabled">Aucune arête sortante.</p>
          ) : (
            <ul className="flex flex-col">
              {asset.leadsOut.map((l) => (
                <li key={l.target}>
                  <button
                    type="button"
                    onClick={() => onOpen(l.target)}
                    className="flex w-full items-center gap-2 py-1.5 text-left transition-colors duration-100 hover:bg-bg-panel-raised/60"
                    title={`ρ ${l.rho.toFixed(2)}`}
                  >
                    <span className="h-2 w-2 shrink-0" style={{ background: rhoColor(l.corr) }} />
                    <span className="text-label-sm text-text-primary">{l.target}</span>
                    <span className="text-mono-sm text-text-disabled">→ {l.lagMin}m</span>
                    <span className="tnum ml-auto text-value-sm" style={{ color: rhoColor(l.corr) }}>
                      {formatRho(l.corr)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  )
}
