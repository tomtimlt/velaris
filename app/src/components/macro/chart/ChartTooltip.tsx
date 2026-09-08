import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface ChartTooltipProps {
  /** Cursor x in px within the chart container. */
  anchorX: number
  /** Container width in px — used to flip the tooltip before it clips. */
  containerWidth: number
  top?: number
  /** Estimated tooltip width used for the flip decision. */
  estWidth?: number
  offset?: number
  className?: string
  children: ReactNode
}

/**
 * Absolutely-positioned crosshair tooltip that flips to the left of the cursor
 * when it would overflow the container's right edge.
 */
export default function ChartTooltip({
  anchorX,
  containerWidth,
  top = 8,
  estWidth = 144,
  offset = 12,
  className,
  children,
}: ChartTooltipProps) {
  const flip = anchorX + offset + estWidth > containerWidth
  const left = flip ? Math.max(anchorX - offset - estWidth, 0) : anchorX + offset

  return (
    <div
      className={cn(
        'pointer-events-none absolute z-10 min-w-[132px] border border-border-strong bg-bg-panel-raised p-2',
        className,
      )}
      style={{ left, top }}
    >
      {children}
    </div>
  )
}

/** One label/value line inside a tooltip, with an optional color chip. */
export function TooltipRow({
  color,
  label,
  value,
  tone,
}: {
  color?: string
  label: string
  value: string
  tone?: 'up' | 'down' | 'neutral'
}) {
  return (
    <div className="flex h-5 items-center gap-1.5">
      {color && <span className="h-2 w-2 shrink-0" style={{ background: color }} />}
      <span className="text-mono-sm font-semibold text-text-primary">{label}</span>
      <span
        className={cn(
          'tnum ml-auto pl-3 text-mono-sm',
          tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-text-primary',
        )}
      >
        {value}
      </span>
    </div>
  )
}

/** Date/time caption at the top of a tooltip. */
export function TooltipHeader({ children }: { children: ReactNode }) {
  return <div className="tnum mb-1 text-mono-sm text-text-secondary">{children}</div>
}
