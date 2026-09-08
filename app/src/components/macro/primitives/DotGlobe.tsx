import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { landDots } from '@/lib/worldDots'
import { useMeasure } from '@/components/macro/utils'
import { CHART } from '@/components/macro/chart/palette'
import { createBackdrop } from '@/components/macro/chart/backdrop'

export type GlobeMarker = { id: string; label: string; lon: number; lat: number }

const DEG = Math.PI / 180

/** Idle rotation, degrees per second — one turn every 72s. */
const SPIN_PER_SEC = 5

/** Tilt is clamped: past this the lattice degenerates into a pole-on smear. */
const MAX_TILT = 62

/** Pointer travel, in px, still read as a click rather than a drag. */
const CLICK_SLOP = 4

/** Hit radius around a marker, in px. */
const HIT_PX = 15

/**
 * Depth shading steps. Fading each dot individually would mean one canvas
 * state change per dot; bucketing into a handful of bands makes it one per
 * band, which is what keeps several thousand dots inside a frame budget.
 */
const BANDS = 7
const LAND_BANDS = Array.from(
  { length: BANDS },
  (_, i) => `rgba(124,124,140,${(0.22 + (0.78 * (i + 1)) / BANDS).toFixed(3)})`,
)

type Projected = { x: number; y: number; front: boolean }

/**
 * Rotating dot globe with selectable markers.
 *
 * Rendered to canvas rather than SVG: the lattice is a few thousand points
 * redrawn every frame, which is a per-node DOM update in SVG and a tight loop
 * over typed arrays here. Rotation, drag and hover live in refs so the
 * animation loop never triggers a React render — only selection does.
 */
export default function DotGlobe({
  markers,
  selected,
  onSelect,
  renderCard,
  backdrop = false,
}: {
  markers: GlobeMarker[]
  selected: string | null
  onSelect: (id: string | null) => void
  /** Card anchored above the selected marker. */
  renderCard?: (marker: GlobeMarker) => ReactNode
  /** Draw the ambient market backdrop behind the globe. */
  backdrop?: boolean
}) {
  const [wrapRef, { width, height }] = useMeasure<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)

  // Everything the animation loop reads lives in a ref: the loop runs at
  // 60fps and must not be torn down and rebuilt whenever a prop changes.
  const rotation = useRef({ lambda: 10, phi: 22 })
  const pointer = useRef({ down: false, x: 0, y: 0, travel: 0 })
  const projected = useRef(new Map<string, Projected>())
  const markersRef = useRef(markers)
  const selectedRef = useRef(selected)
  const hoveredRef = useRef(hovered)

  useEffect(() => {
    markersRef.current = markers
  }, [markers])
  useEffect(() => {
    selectedRef.current = selected
  }, [selected])
  useEffect(() => {
    hoveredRef.current = hovered
  }, [hovered])

  /** Lattice flattened into typed arrays: the per-frame loop is the hot path. */
  const land = useMemo(() => {
    const dots = landDots()
    const sinLat = new Float32Array(dots.length)
    const cosLat = new Float32Array(dots.length)
    const lon = new Float32Array(dots.length)
    dots.forEach((d, i) => {
      sinLat[i] = Math.sin(d.lat * DEG)
      cosLat[i] = Math.cos(d.lat * DEG)
      lon[i] = d.lon * DEG
    })
    return { sinLat, cosLat, lon, count: dots.length }
  }, [])

  const scenery = useMemo(() => (backdrop ? createBackdrop() : null), [backdrop])

  /**
   * Glues the anchored card to its marker without a React render.
   *
   * Called both from the animation loop and straight after a selection
   * change: a tab that is not running animation frames still has to place the
   * card, or clicking a market would leave it invisible.
   */
  const positionCard = useCallback(() => {
    const card = cardRef.current
    if (!card) return
    const id = selectedRef.current
    const p = id ? projected.current.get(id) : undefined
    if (!p || !p.front) {
      card.style.visibility = 'hidden'
      return
    }
    const w = card.offsetWidth
    const h = card.offsetHeight
    const left = Math.min(Math.max(8, p.x - w / 2), Math.max(8, width - w - 8))
    const top = Math.min(Math.max(8, p.y - h - 18), Math.max(8, height - h - 8))
    card.style.visibility = 'visible'
    card.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  }, [width, height])

  useEffect(positionCard, [selected, positionCard])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || width === 0 || height === 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)

    const cx = width / 2
    const cy = height / 2
    // Held back from the panel edges so the backdrop stays visible around it.
    const radius = Math.min(width, height) * 0.38
    const dotSize = Math.max(1.2, radius * 0.011)

    const draw = (elapsed: number) => {
      const { lambda, phi } = rotation.current
      const l0 = lambda * DEG
      const sinP0 = Math.sin(phi * DEG)
      const cosP0 = Math.cos(phi * DEG)

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      // Backdrop first: the opaque sphere below masks whatever runs behind it,
      // which is what gives the globe depth instead of leaving it flat on top.
      scenery?.draw(ctx, width, height, elapsed)

      // Sphere body, then a blue limb glow so the globe reads as an object
      // sitting in front of the panel rather than a flat scatter of dots.
      ctx.fillStyle = '#04040A'
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fill()

      const glow = ctx.createRadialGradient(cx, cy, radius * 0.88, cx, cy, radius * 1.22)
      glow.addColorStop(0, 'rgba(51,153,255,0)')
      glow.addColorStop(0.45, 'rgba(51,153,255,0.16)')
      glow.addColorStop(1, 'rgba(51,153,255,0)')
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(cx, cy, radius * 1.22, 0, Math.PI * 2)
      ctx.fill()

      // Land lattice, one pass per shading band.
      const buckets: number[][] = Array.from({ length: BANDS }, () => [])
      for (let i = 0; i < land.count; i++) {
        const dl = land.lon[i] - l0
        const cosdl = Math.cos(dl)
        const cosc = sinP0 * land.sinLat[i] + cosP0 * land.cosLat[i] * cosdl
        if (cosc <= 0.015) continue
        const x = cx + radius * land.cosLat[i] * Math.sin(dl)
        const y = cy - radius * (cosP0 * land.sinLat[i] - sinP0 * land.cosLat[i] * cosdl)
        const band = Math.min(BANDS - 1, Math.floor(cosc * BANDS))
        buckets[band].push(x, y)
      }
      for (let b = 0; b < BANDS; b++) {
        const pts = buckets[b]
        if (pts.length === 0) continue
        ctx.fillStyle = LAND_BANDS[b]
        for (let i = 0; i < pts.length; i += 2) {
          ctx.fillRect(pts[i] - dotSize / 2, pts[i + 1] - dotSize / 2, dotSize, dotSize)
        }
      }

      // Markers, drawn over the lattice and recorded for hit-testing.
      const next = new Map<string, Projected>()
      for (const m of markersRef.current) {
        const dl = m.lon * DEG - l0
        const cosdl = Math.cos(dl)
        const sinLat = Math.sin(m.lat * DEG)
        const cosLat = Math.cos(m.lat * DEG)
        const cosc = sinP0 * sinLat + cosP0 * cosLat * cosdl
        const x = cx + radius * cosLat * Math.sin(dl)
        const y = cy - radius * (cosP0 * sinLat - sinP0 * cosLat * cosdl)
        const front = cosc > 0
        next.set(m.id, { x, y, front })
        if (!front) continue

        const isSelected = m.id === selectedRef.current
        const isHovered = m.id === hoveredRef.current
        const color = isSelected ? CHART.accent : CHART.isolate
        const core = isSelected || isHovered ? 4 : 3

        ctx.fillStyle = isSelected ? 'rgba(255,153,0,0.20)' : 'rgba(51,153,255,0.20)'
        ctx.beginPath()
        ctx.arc(x, y, core * 3, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(x, y, core, 0, Math.PI * 2)
        ctx.fill()

        if (isSelected || isHovered) {
          ctx.strokeStyle = color
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(x, y, core * 2.4, 0, Math.PI * 2)
          ctx.stroke()

          if (!isSelected) {
            ctx.fillStyle = CHART.marker
            ctx.font = '600 11px Inter, system-ui, sans-serif'
            ctx.textBaseline = 'middle'
            ctx.fillText(m.label, x + core * 3.2, y)
          }
        }
      }
      projected.current = next

      positionCard()
    }

    // First frame drawn synchronously: a backgrounded tab never runs animation
    // frames, so waiting for the loop would leave the globe blank until the tab
    // is focused — the same reason useMeasure seeds its size before paint.
    draw(0)

    let raf = 0
    let last = performance.now()
    // The backdrop keeps its own clock: it goes on moving while the globe is
    // held still by a drag or a selection.
    let elapsed = 0
    const frame = (now: number) => {
      // Clamped so a backgrounded tab does not resume with one huge jump.
      const dt = Math.min(0.064, (now - last) / 1000)
      last = now
      elapsed += dt
      // Idle spin stops while the user is dragging, and while a marker is
      // selected — a card anchored to a moving point is unreadable.
      if (!pointer.current.down && selectedRef.current == null) {
        rotation.current.lambda += SPIN_PER_SEC * dt
      }
      draw(elapsed)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
    // positionCard is stable per size, so this adds no extra teardowns.
  }, [width, height, land, scenery, positionCard])

  /** Nearest front-facing marker within the hit radius. */
  const markerAt = (x: number, y: number): string | null => {
    let best: string | null = null
    let bestDist = HIT_PX * HIT_PX
    for (const [id, p] of projected.current) {
      if (!p.front) continue
      const d = (p.x - x) ** 2 + (p.y - y) ** 2
      if (d < bestDist) {
        bestDist = d
        best = id
      }
    }
    return best
  }

  const localPoint = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointer.current = { down: true, x: e.clientX, y: e.clientY, travel: 0 }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = pointer.current
    if (p.down) {
      const dx = e.clientX - p.x
      const dy = e.clientY - p.y
      p.travel += Math.abs(dx) + Math.abs(dy)
      p.x = e.clientX
      p.y = e.clientY
      rotation.current.lambda -= dx * 0.28
      rotation.current.phi = Math.max(-MAX_TILT, Math.min(MAX_TILT, rotation.current.phi + dy * 0.22))
      return
    }
    const { x, y } = localPoint(e)
    const hit = markerAt(x, y)
    if (hit !== hoveredRef.current) setHovered(hit)
  }

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = pointer.current
    p.down = false
    if (p.travel > CLICK_SLOP) return
    const { x, y } = localPoint(e)
    onSelect(markerAt(x, y))
  }

  const selectedMarker = markers.find((m) => m.id === selected) ?? null

  return (
    <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden bg-bg-app">
      <canvas
        ref={canvasRef}
        style={{ width, height }}
        className={hovered ? 'cursor-pointer' : 'cursor-grab'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => setHovered(null)}
      />

      {/* Canvas markers are invisible to keyboards and screen readers, so the
          same selection is offered as a real focusable control list. */}
      <div className="sr-only">
        {markers.map((m) => (
          <button key={m.id} type="button" onClick={() => onSelect(m.id)}>
            {m.label}
          </button>
        ))}
      </div>

      {selectedMarker && renderCard && (
        <div
          ref={cardRef}
          style={{ visibility: 'hidden' }}
          className="pointer-events-auto absolute left-0 top-0 w-[240px]"
        >
          {renderCard(selectedMarker)}
        </div>
      )}
    </div>
  )
}
