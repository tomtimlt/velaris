import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { formatUpdated } from './utils'

interface PanelProps {
  title: string
  /** Extra right-aligned header content (live dot, range control…). */
  meta?: ReactNode
  updatedAt?: string | number | null
  stale?: boolean
  loading?: boolean
  /** Skeleton layout shown while loading. */
  skeleton?: ReactNode
  /** Total fetch failure with no last-good data → centered retry state. */
  error?: boolean
  onRetry?: () => void
  className?: string
  bodyClassName?: string
  children: ReactNode
}

/**
 * Shared panel anatomy — rounded card with a single-line header.
 */
export default function Panel({
  title,
  meta,
  updatedAt,
  stale,
  loading,
  skeleton,
  error,
  onRetry,
  className,
  bodyClassName,
  children,
}: PanelProps) {
  const updated = formatUpdated(updatedAt)
  return (
    <section
      className={cn(
        'ui-card flex min-h-0 flex-col',
        className,
      )}
    >
      <header className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2">
        <h2 className="ui-panel-title shrink-0 whitespace-nowrap">
          {title}
        </h2>
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          {meta}
          {stale && (
            <span className="rounded-md bg-warn px-1.5 py-px text-[10px] font-bold uppercase leading-[14px] text-bg-app">
              Stale
            </span>
          )}
          {updated && (
            <span className="tnum shrink-0 whitespace-nowrap text-mono-sm text-text-secondary">
              Updated {updated}
            </span>
          )}
        </div>
      </header>

      {error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4">
          <p className="text-body text-text-secondary">Data unavailable</p>
          <button
            type="button"
            onClick={onRetry}
            className="flex h-8 items-center rounded-lg bg-bg-input px-4 text-label-sm text-text-primary transition-colors duration-150 hover:bg-border-strong"
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="min-h-0 flex-1 overflow-hidden p-4">{skeleton}</div>
      ) : (
        <div className={cn('flex min-h-0 flex-1 flex-col overflow-hidden p-4', bodyClassName)}>
          {children}
        </div>
      )}
    </section>
  )
}
