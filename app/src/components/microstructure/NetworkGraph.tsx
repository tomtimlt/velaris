import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import EmptyState from '@/components/macro/primitives/EmptyState'
import { classColor, rhoColor, type NetworkData, type NetworkNode } from './shared'
import {
  CENTER,
  labelFontSize,
  layoutNetwork,
  shouldLabel,
  VB,
} from './networkLayout'

interface NetworkGraphProps {
  data: NetworkData
  rhoFloor: number
  showComove: boolean
  showLeads: boolean
  classFilter: string | null
  hoverKey: string | null
  onHover: (key: string | null) => void
  onOpen: (key: string) => void
}

const K_MIN = 0.5
const K_MAX = 5

interface View {
  x: number
  y: number
  k: number
}

const HOME: View = { x: 0, y: 0, k: 1 }

/** Zoom toward `focus` (viewBox coords): the focused graph point stays put. */
function zoomToward(v: View, k: number, focus: { x: number; y: number }): View {
  const r = k / v.k
  return { k, x: focus.x - (focus.x - v.x) * r, y: focus.y - (focus.y - v.y) * r }
}

function NetworkGraph({
  data,
  rhoFloor,
  showComove,
  showLeads,
  classFilter,
  hoverKey,
  onHover,
  onOpen,
}: NetworkGraphProps) {
  const [view, setView] = useState<View>(HOME)
  const svgRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const suppressClickRef = useRef(false)

  const visibleNodes = useMemo(
    () => data.nodes.filter((n) => classFilter == null || n.klass === classFilter),
    [data.nodes, classFilter],
  )
  const visible = useMemo(() => new Set(visibleNodes.map((n) => n.key)), [visibleNodes])
  const positions = useMemo(
    () => layoutNetwork(visibleNodes, data.nodes),
    [visibleNodes, data.nodes],
  )
  const ringCount = useMemo(() => {
    let max = -1
    for (const p of positions.values()) if (p.ringIdx > max) max = p.ringIdx
    return max + 1
  }, [positions])
  const ringSizes = useMemo(() => {
    const counts = new Map<string, number>()
    for (const n of visibleNodes) counts.set(n.klass, (counts.get(n.klass) ?? 0) + 1)
    return counts
  }, [visibleNodes])

  const links = useMemo(
    () =>
      showComove
        ? data.links.filter(
            (l) =>
              visible.has(l.source) &&
              visible.has(l.target) &&
              Math.abs(l.rho) >= rhoFloor,
          )
        : [],
    [data.links, showComove, rhoFloor, visible],
  )

  const leads = useMemo(
    () =>
      showLeads
        ? data.leads.filter(
            (l) =>
              visible.has(l.source) &&
              visible.has(l.target) &&
              Math.abs(l.rho) >= rhoFloor,
          )
        : [],
    [data.leads, showLeads, rhoFloor, visible],
  )

  /** Keys directly connected to the hovered node, for the dim pass. */
  const neighborhood = useMemo(() => {
    if (hoverKey == null) return null
    const set = new Set<string>([hoverKey])
    for (const l of links) {
      if (l.source === hoverKey) set.add(l.target)
      if (l.target === hoverKey) set.add(l.source)
    }
    for (const l of leads) {
      if (l.source === hoverKey) set.add(l.target)
      if (l.target === hoverKey) set.add(l.source)
    }
    return set
  }, [hoverKey, links, leads])

  const dim = (key: string) => (neighborhood == null || neighborhood.has(key) ? 1 : 0.12)

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const ctm = svg.getScreenCTM()
      if (!ctm) return
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
      setView((v) =>
        zoomToward(
          v,
          Math.min(K_MAX, Math.max(K_MIN, v.k * Math.exp(-e.deltaY * 0.0016))),
          { x: pt.x, y: pt.y },
        ),
      )
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  const zoomStep = (dir: 1 | -1) =>
    setView((v) =>
      zoomToward(
        v,
        Math.min(K_MAX, Math.max(K_MIN, v.k * (dir > 0 ? 1.35 : 1 / 1.35))),
        { x: CENTER, y: CENTER },
      ),
    )

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    const ctm = svgRef.current?.getScreenCTM()
    if (!drag || drag.id !== e.pointerId || !ctm) return
    const dx = (e.clientX - drag.x) / ctm.a
    const dy = (e.clientY - drag.y) / ctm.a
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return
    drag.moved = true
    drag.x = e.clientX
    drag.y = e.clientY
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
  }

  const endDrag = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    if (!drag || drag.id !== e.pointerId) return
    dragRef.current = null
    if (drag.moved) {
      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 0)
    }
  }

  const openIfNotPan = (key: string) => {
    if (suppressClickRef.current) return
    onOpen(key)
  }

  const onNodeKey = (e: React.KeyboardEvent, key: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onOpen(key)
    }
  }

  if (visibleNodes.length === 0) {
    return <EmptyState message="No nodes in this class." />
  }

  return (
    <div className="relative min-h-0 flex-1" role="application" aria-label="Cross-asset network">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VB} ${VB}`}
        className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <defs>
          <marker id="leadArrowUp" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 Z" fill="rgb(var(--up))" />
          </marker>
          <marker id="leadArrowDown" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 Z" fill="rgb(var(--down))" />
          </marker>
          <filter id="labelHalo" x="-30%" y="-30%" width="160%" height="160%">
            <feMorphology operator="dilate" radius="1.2" in="SourceAlpha" result="dilated" />
            <feFlood floodColor="#000000" floodOpacity="0.92" result="ink" />
            <feComposite in="ink" in2="dilated" operator="in" result="outline" />
            <feMerge>
              <feMergeNode in="outline" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {links.map((l) => {
            const a = positions.get(l.source)
            const b = positions.get(l.target)
            if (!a || !b) return null
            const mx = (a.x + b.x) / 2
            const my = (a.y + b.y) / 2
            const dx = b.x - a.x
            const dy = b.y - a.y
            const dist = Math.hypot(dx, dy) || 1
            const k = dist * 0.08
            const cx = mx - (dy / dist) * k
            const cy = my + (dx / dist) * k
            const strong = Math.abs(l.rho)
            const touched = hoverKey === l.source || hoverKey === l.target
            const opacity =
              neighborhood != null && !touched
                ? 0.06
                : l.backbone
                  ? 0.28
                  : 0.25 + strong * 0.6
            return (
              <path
                key={`${l.source}:${l.target}`}
                d={`M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}`}
                fill="none"
                stroke={rhoColor(l.rho)}
                strokeWidth={l.backbone ? 0.9 : 0.7 + strong * 2}
                strokeOpacity={opacity}
                strokeDasharray={l.backbone ? '6 7' : undefined}
              >
                <title>
                  {l.source} ~ {l.target} · ρ {l.rho.toFixed(3)}
                  {l.backbone ? ' · backbone' : ''}
                </title>
              </path>
            )
          })}

          {leads.map((l) => {
            const a = positions.get(l.source)
            const b = positions.get(l.target)
            if (!a || !b) return null
            const dx = b.x - a.x
            const dy = b.y - a.y
            const dist = Math.hypot(dx, dy) || 1
            const ux = dx / dist
            const uy = dy / dist
            const sx = a.x + ux * (a.r + 3)
            const sy = a.y + uy * (a.r + 3)
            const tx = b.x - ux * (b.r + 7)
            const ty = b.y - uy * (b.r + 7)
            const mx = (sx + tx) / 2
            const my = (sy + ty) / 2
            const k = dist * -0.12
            const cx = mx - uy * k
            const cy = my + ux * k
            const touched = hoverKey === l.source || hoverKey === l.target
            return (
              <path
                key={`lead:${l.source}:${l.target}`}
                d={`M${sx},${sy} Q${cx},${cy} ${tx},${ty}`}
                fill="none"
                stroke={rhoColor(l.corr)}
                strokeWidth={1.2}
                strokeDasharray="4 3"
                strokeOpacity={neighborhood != null && !touched ? 0.08 : 0.85}
                markerEnd={l.corr >= 0 ? 'url(#leadArrowUp)' : 'url(#leadArrowDown)'}
              >
                <title>
                  {l.source} → {l.target} · lag {l.lagMin}m · r {l.corr.toFixed(3)} (ρ{' '}
                  {l.rho.toFixed(2)})
                </title>
              </path>
            )
          })}

          {visibleNodes.map((n: NetworkNode) => {
            const p = positions.get(n.key)
            if (!p) return null
            const color = classColor(n.klass)
            const hovered = hoverKey === n.key
            const members = ringSizes.get(n.klass) ?? 1
            const showLabel = shouldLabel(p, ringCount, members, hovered, view.k)
            const angle = Math.atan2(p.y - CENTER, p.x - CENTER)
            const ux = Math.cos(angle)
            const uy = Math.sin(angle)
            const isOuter = p.ringIdx === ringCount - 1
            const labelOffset = p.r + (isOuter ? 14 : 10)
            const lx = p.x + ux * labelOffset
            const ly = p.y + uy * labelOffset
            const anchor = ux > 0.3 ? 'start' : ux < -0.3 ? 'end' : 'middle'
            const labelSize = labelFontSize(hovered, view.k)
            return (
              <g
                key={n.key}
                opacity={dim(n.key)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={n.key}
                onPointerEnter={() => onHover(n.key)}
                onPointerLeave={() => onHover(null)}
                onClick={() => openIfNotPan(n.key)}
                onKeyDown={(e) => onNodeKey(e, n.key)}
              >
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={p.r}
                  fill="#000000"
                  stroke={color}
                  strokeWidth={hovered ? 3 : 2}
                />
                <circle cx={p.x} cy={p.y} r={p.r * 0.35} fill={color} opacity={0.9} />
                {showLabel && (
                  <text
                    x={lx}
                    y={ly}
                    textAnchor={anchor}
                    dominantBaseline="middle"
                    filter="url(#labelHalo)"
                    className={cn('pointer-events-none select-none')}
                    fill={hovered ? '#FFFFFF' : '#EDEDF2'}
                    fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
                    fontSize={labelSize}
                    fontWeight={hovered ? 700 : 600}
                    stroke="#000000"
                    strokeWidth={2.8 / view.k}
                    strokeLinejoin="round"
                    paintOrder="stroke fill"
                  >
                    {n.key}
                  </text>
                )}
                <title>
                  {n.key} · vol {n.vol.toFixed(1)}%
                </title>
              </g>
            )
          })}
        </g>
      </svg>

      <div className="absolute bottom-2 right-2 z-10 flex items-center rounded-lg border border-border bg-bg-panel">
        <button
          type="button"
          title="Zoom out"
          onClick={() => zoomStep(-1)}
          className="flex h-6 w-6 items-center justify-center text-text-secondary transition-colors duration-150 hover:bg-bg-input hover:text-text-primary"
        >
          −
        </button>
        <button
          type="button"
          title="Reset view"
          onClick={() => setView(HOME)}
          className="tnum flex h-6 items-center px-1.5 text-mono-sm text-text-secondary transition-colors duration-150 hover:bg-bg-input hover:text-text-primary"
        >
          {Math.round(view.k * 100)}%
        </button>
        <button
          type="button"
          title="Zoom in"
          onClick={() => zoomStep(1)}
          className="flex h-6 w-6 items-center justify-center text-text-secondary transition-colors duration-150 hover:bg-bg-input hover:text-text-primary"
        >
          +
        </button>
      </div>
    </div>
  )
}

export default memo(NetworkGraph)
