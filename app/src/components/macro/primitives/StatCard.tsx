import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface StatCardProps {
  label: string
  value: ReactNode
  /** Small caption under the value, e.g. "Latest · Jun 5". */
  caption?: string
  /** Right-aligned change indicator — pass a <Delta/>. */
  trailing?: ReactNode
  /** Flat cell for KPI strips: no border, divided by the parent instead. */
  bare?: boolean
  className?: string
}

/** KPI cell — Macro Data overview cards and the Interest Rates strip. */
export default function StatCard({
  label,
  value,
  caption,
  trailing,
  bare = false,
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col justify-between gap-2 p-3',
        !bare && 'ui-card',
        className,
      )}
    >
      <span className="truncate text-section-label uppercase text-text-secondary">{label}</span>
      <div className="flex items-end justify-between gap-2">
        <span className="tnum truncate text-value-lg text-text-primary">{value}</span>
        {trailing}
      </div>
      {caption && <span className="truncate text-mono-sm text-text-secondary">{caption}</span>}
    </div>
  )
}

/** Compact label/value pair for dense strips — no border, tight vertical rhythm. */
export function StatCell({
  label,
  value,
  tone,
  className,
}: {
  label: string
  value: ReactNode
  tone?: 'up' | 'down' | 'neutral'
  className?: string
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1 px-4 py-3', className)}>
      <span className="truncate text-section-label uppercase text-text-secondary">{label}</span>
      <span
        className={cn(
          'tnum truncate text-value-md',
          tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-text-primary',
        )}
      >
        {value}
      </span>
    </div>
  )
}
