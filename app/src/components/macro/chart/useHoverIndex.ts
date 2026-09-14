import { useCallback, useState } from 'react'
import type { Plot } from './scale'

export interface HoverState {
  /** Snapped point index under the cursor, or null when not hovering. */
  index: number | null
  /** Raw cursor Y in px, clamped to the plot area — drives the horizontal crosshair. */
  mouseY: number
  onMouseMove: (e: React.MouseEvent<SVGRectElement>) => void
  onMouseLeave: () => void
  onMouseDown?: (e: React.MouseEvent<SVGRectElement>) => void
  onMouseUp?: (e: React.MouseEvent<SVGRectElement>) => void
  clear: () => void
}

/**
 * Capture-rect Y (`clientY - rect.top`) is plot-relative; ChartFrame consumes
 * SVG-absolute coordinates. Shift by `paddingTop` after clamping to the plot.
 */
export function svgMouseY(plotRelativeY: number, paddingTop: number, plotH: number): number {
  return Math.min(plotH, Math.max(0, plotRelativeY)) + paddingTop
}

/**
 * Crosshair tracking for an SVG plot: the vertical line snaps to the nearest
 * data index while the horizontal line follows the cursor freely.
 *
 * Pass `{ index, onIndex }` to sync several panes; omit it and the hook stays
 * self-contained so existing charts keep their own hover.
 */
export function useHoverIndex(
  plot: Plot,
  sync?: { index: number | null; onIndex: (index: number | null) => void },
): HoverState {
  const [localIndex, setLocalIndex] = useState<number | null>(null)
  const [mouseY, setMouseY] = useState(0)
  const { padding, plotH, indexAt } = plot
  const index = sync ? sync.index : localIndex
  const setIndex = sync ? sync.onIndex : setLocalIndex

  const onMouseMove = useCallback(
    (e: React.MouseEvent<SVGRectElement>) => {
      const rect = e.currentTarget.getBoundingClientRect()
      setIndex(indexAt(e.clientX - rect.left))
      const py = e.clientY - rect.top
      setMouseY(svgMouseY(py, padding.top, plotH))
    },
    [indexAt, padding.top, plotH, setIndex],
  )

  const clear = useCallback(() => setIndex(null), [setIndex])

  return { index, mouseY, onMouseMove, onMouseLeave: clear, clear }
}
