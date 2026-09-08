/**
 * Land lattice for the globe: a set of lon/lat points that fall on land.
 *
 * The atlas ships as SVG outlines (WORLD_PATHS), which answer "where is the
 * coastline" but not "is this point on land" — the question a dot map asks
 * thousands of times. Rasterising the outlines once and sampling the pixels
 * turns the second question into an array lookup, and keeps the atlas as the
 * single source of geography rather than adding a second dataset that could
 * drift from it.
 */
import { WORLD_PATHS } from './worldPaths'

export type LandDot = { lon: number; lat: number }

/** The atlas viewBox — equirectangular, so pixel ↔ lon/lat is linear. */
const MAP_W = 1000
const MAP_H = 500

/** Angular spacing of the lattice. Smaller reads denser and costs more dots. */
const STEP_DEG = 1.7

/**
 * Latitudes beyond this are dropped. They carry no markets, and an
 * orthographic projection crushes them into an unreadable smear at the poles.
 */
const MAX_LAT = 82

let cache: LandDot[] | null = null

/** The lattice, built on first use and reused for the life of the page. */
export function landDots(): LandDot[] {
  if (!cache) cache = build()
  return cache
}

function build(): LandDot[] {
  const canvas = document.createElement('canvas')
  canvas.width = MAP_W
  canvas.height = MAP_H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []

  ctx.fillStyle = '#FFFFFF'
  for (const d of WORLD_PATHS) {
    if (isSeamArtifact(d)) continue
    ctx.fill(new Path2D(d))
  }
  const { data } = ctx.getImageData(0, 0, MAP_W, MAP_H)

  const dots: LandDot[] = []
  for (let lat = -MAX_LAT; lat <= MAX_LAT; lat += STEP_DEG) {
    // Meridians converge toward the poles, so a fixed longitude step would
    // bunch the dots there. Widening it by 1/cos(lat) keeps the spacing even
    // on the sphere, which is the surface the lattice is actually drawn on.
    const lonStep = STEP_DEG / Math.max(0.15, Math.cos(lat * (Math.PI / 180)))
    for (let lon = -180; lon < 180; lon += lonStep) {
      const x = Math.floor(((lon + 180) / 360) * MAP_W)
      const y = Math.floor(((90 - lat) / 180) * MAP_H)
      if (data[(y * MAP_W + x) * 4 + 3] > 128) dots.push({ lon, lat })
    }
  }
  return dots
}

/**
 * True for the atlas's antimeridian seams.
 *
 * Where a polygon wraps past 180° the projection leaves a hairline sliver
 * stretched across the full map width. Filling it lays a false band of dots
 * straight across an empty ocean, so those paths are skipped: spanning nearly
 * every longitude while covering almost no latitude is not a shape any
 * landmass has.
 */
function isSeamArtifact(d: string): boolean {
  const nums = d.match(/-?\d+(?:\.\d+)?/g)
  if (!nums || nums.length < 4) return false

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = Number(nums[i])
    const y = Number(nums[i + 1])
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return maxX - minX > MAP_W * 0.9 && maxY - minY < 12
}
