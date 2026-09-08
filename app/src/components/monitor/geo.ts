/** Great-circle helpers for news/trade arcs and zone disks. */

const DEG = Math.PI / 180
const RAD = 180 / Math.PI

export function wrapLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180
}

/** Shift consecutive longitudes so the path takes the short way (±180). */
export function unwrapLongitudes(pts: [number, number][]): [number, number][] {
  if (pts.length === 0) return []
  const out: [number, number][] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    let lon = pts[i][0]
    const prev = out[i - 1][0]
    while (lon - prev > 180) lon -= 360
    while (lon - prev < -180) lon += 360
    out.push([lon, pts[i][1]])
  }
  return out
}

/**
 * Split a path at the antimeridian so MapLibre does not draw a stroke
 * across the whole map (US → Asia wrapping through Europe/Africa).
 */
export function splitAntimeridian(pts: [number, number][]): [number, number][][] {
  const unwrapped = unwrapLongitudes(pts)
  const parts: [number, number][][] = []
  let cur: [number, number][] = []
  for (const [lon, lat] of unwrapped) {
    const wrapped: [number, number] = [wrapLon(lon), lat]
    if (cur.length > 0 && Math.abs(wrapped[0] - cur[cur.length - 1][0]) > 180) {
      if (cur.length >= 2) parts.push(cur)
      cur = [wrapped]
    } else {
      cur.push(wrapped)
    }
  }
  if (cur.length >= 2) parts.push(cur)
  return parts
}

export function pointAt(pts: [number, number][], t: number): [number, number] {
  if (pts.length === 0) return [0, 0]
  if (pts.length === 1) return pts[0]
  const x = Math.min(1, Math.max(0, t)) * (pts.length - 1)
  const i = Math.min(pts.length - 2, Math.floor(x))
  const f = x - i
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]
}

/** Inclusive slice of a polyline, t in [0, 1] along vertex index. */
export function slicePath(pts: [number, number][], t0: number, t1: number): [number, number][] {
  if (pts.length < 2) return pts.slice()
  const a = Math.min(1, Math.max(0, t0))
  const b = Math.min(1, Math.max(0, t1))
  if (b <= a) return []
  const n = pts.length - 1
  const out: [number, number][] = [pointAt(pts, a)]
  const firstInterior = Math.floor(a * n) + 1
  const lastInterior = Math.floor(b * n)
  for (let i = firstInterior; i <= lastInterior && i < pts.length; i++) out.push(pts[i])
  const end = pointAt(pts, b)
  const last = out[out.length - 1]
  if (Math.hypot(end[0] - last[0], end[1] - last[1]) > 1e-6) out.push(end)
  return out
}

export function greatCircle(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number,
  n = 48,
): [number, number][] {
  const φ1 = lat1 * DEG
  const λ1 = lon1 * DEG
  const φ2 = lat2 * DEG
  const λ2 = lon2 * DEG
  const x1 = Math.cos(φ1) * Math.cos(λ1)
  const y1 = Math.cos(φ1) * Math.sin(λ1)
  const z1 = Math.sin(φ1)
  const x2 = Math.cos(φ2) * Math.cos(λ2)
  const y2 = Math.cos(φ2) * Math.sin(λ2)
  const z2 = Math.sin(φ2)
  const d = Math.acos(Math.min(1, Math.max(-1, x1 * x2 + y1 * y2 + z1 * z2)))
  if (d < 1e-6) return [[lon1, lat1], [lon2, lat2]]
  const pts: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = Math.sin((1 - t) * d) / Math.sin(d)
    const b = Math.sin(t * d) / Math.sin(d)
    const x = a * x1 + b * x2
    const y = a * y1 + b * y2
    const z = a * z1 + b * z2
    pts.push([(Math.atan2(y, x) * RAD), (Math.atan2(z, Math.hypot(x, y)) * RAD)])
  }
  return pts
}

export function destination(lon: number, lat: number, bearingDeg: number, km: number): [number, number] {
  const δ = km / 6371
  const θ = bearingDeg * DEG
  const φ1 = lat * DEG
  const λ1 = lon * DEG
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ))
  const λ2 =
    λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2))
  return [λ2 * RAD, φ2 * RAD]
}

export function circlePolygon(lon: number, lat: number, radiusKm: number, steps = 64): [number, number][] {
  const ring: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    ring.push(destination(lon, lat, (i / steps) * 360, radiusKm))
  }
  return ring
}

export function arcLine(
  lon: number,
  lat: number,
  radiusKm: number,
  fraction: number,
  steps = 48,
): [number, number][] {
  const n = Math.max(2, Math.round(steps * Math.min(1, Math.max(0, fraction))))
  const pts: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    pts.push(destination(lon, lat, (i / steps) * 360 - 90, radiusKm))
  }
  return pts
}

/** Pixel lane so export/import and neighbouring corridors don't share a click target. */
export function tradeOffset(dir: 'export' | 'import', index: number): number {
  const px = 8 + index * 5
  return dir === 'export' ? px : -px
}
