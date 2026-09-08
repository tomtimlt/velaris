/**
 * Deterministic concentric-ring layout for the microstructure network.
 * Largest classes sit on the outer rings; radius is sized by headcount so
 * nodes keep a minimum chord of `2 * rMax + margin`.
 */

export interface LayoutNode {
  key: string
  klass: string
  vol: number
}

export interface Positioned {
  node: LayoutNode
  x: number
  y: number
  r: number
  radius: number
  ringIdx: number
}

export const VB = 1000
export const CENTER = VB / 2
export const R_MAX = VB / 2 - 90
export const NODE_R_MAX = 20
export const NODE_R_MIN = 6
/** Extra gap between neighbouring nodes on a ring, beyond 2 * rMax. */
export const NODE_MARGIN = 8
export const RING_GAP = 36
export const INNER_MIN = 90
/**
 * Label every node on a ring whose radius is at least this fraction of R_MAX,
 * plus every ring with few enough members to stay readable.
 */
export const LABEL_RADIUS_RATIO = 0.52
export const LABEL_COUNT_MAX = 12

export function nodeRadius(vol: number, vMax: number): number {
  return NODE_R_MIN + Math.sqrt(vol / Math.max(vMax, 1)) * (NODE_R_MAX - NODE_R_MIN)
}

function minRadiusForCount(n: number): number {
  if (n <= 1) return INNER_MIN
  const step = 2 * NODE_R_MAX + NODE_MARGIN
  return (n * step) / (2 * Math.PI)
}

export function layoutNetwork(nodes: LayoutNode[], universe: LayoutNode[] = nodes): Map<string, Positioned> {
  const byClass = new Map<string, LayoutNode[]>()
  for (const n of nodes) {
    byClass.set(n.klass, [...(byClass.get(n.klass) ?? []), n])
  }
  // Smallest class inside, most populated outside.
  const classes = [...byClass.entries()].sort((a, b) => a[1].length - b[1].length || a[0].localeCompare(b[0]))
  const vMax = Math.max(...universe.map((n) => n.vol), 1)

  const radii: number[] = []
  let prev = INNER_MIN - RING_GAP
  for (const [, members] of classes) {
    const needed = Math.max(INNER_MIN, minRadiusForCount(members.length))
    const radius = Math.max(prev + RING_GAP, needed)
    radii.push(radius)
    prev = radius
  }

  const outer = radii[radii.length - 1] ?? INNER_MIN
  const scale = outer > R_MAX ? R_MAX / outer : 1

  const out = new Map<string, Positioned>()
  classes.forEach(([, members], ringIdx) => {
    const radius = radii[ringIdx] * scale
    const phase = ringIdx * 2.39996
    members
      .slice()
      .sort((a, b) => a.key.localeCompare(b.key))
      .forEach((node, i) => {
        const angle = phase + (i / Math.max(members.length, 1)) * Math.PI * 2
        out.set(node.key, {
          node,
          x: CENTER + radius * Math.cos(angle),
          y: CENTER + radius * Math.sin(angle),
          r: nodeRadius(node.vol, vMax),
          radius,
          ringIdx,
        })
      })
  })
  return out
}

export function shouldLabel(
  pos: Pick<Positioned, 'radius' | 'ringIdx'>,
  ringCount: number,
  memberCount: number,
  hovered: boolean,
  zoomK: number,
): boolean {
  if (hovered || zoomK >= 1.35) return true
  if (memberCount <= LABEL_COUNT_MAX) return true
  if (ringIdxIsOuter(pos.ringIdx, ringCount)) return true
  return pos.radius > R_MAX * LABEL_RADIUS_RATIO
}

function ringIdxIsOuter(ringIdx: number, ringCount: number): boolean {
  return ringCount > 0 && ringIdx === ringCount - 1
}

export function labelFontSize(hovered: boolean, k: number): number {
  return (hovered ? 13.5 : 12) / k
}

export function chordSpacing(n: number, radius: number): number {
  if (n <= 1) return Infinity
  return 2 * radius * Math.sin(Math.PI / n)
}
