import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

export interface LegendItem {
  key: string
  color: string
  /** Ranked value shown on the right of the row. */
  value: number
  /** Pre-formatted price level shown under the key. */
  level?: string
}

export interface LegendRailProps {
  items: LegendItem[]
  hiddenKeys?: string[]
  /** Row currently isolated in the chart, highlighted rather than removed. */
  activeKey?: string | null
  onToggle?: (key: string) => void
  onHover?: (key: string | null) => void
  format?: (v: number) => string
  /** Colour the value by sign. */
  signed?: boolean
  className?: string
}

/**
 * Legend / ranking rail beside a chart: a colour chip, the series key and its
 * current value. Hovering a row focuses that series; clicking it is left to
 * the panel, which isolates that series in the chart and passes the key back
 * as `activeKey`. A click never removes the row — it stays put and lights up
 * with a raised background; its colour chip stays the series' own colour,
 * since only the chart's fill (not its identity) changes when isolated.
 *
 * Only selected series are listed. Rendering the deselected ones greyed out
 * turns a 28-pair rail into a wall of noise where the three the user actually
 * picked are hard to find; the multi-select in the panel header is both the
 * count and the way to bring one back.
 *
 * Wraps horizontally on narrow screens, becomes a fixed-width column at `lg`
 * that scrolls on its own — a 28-pair forex rail is taller than the panel, and
 * the rows must keep their height rather than compress to fit.
 */
export default function LegendRail({
  items,
  hiddenKeys = [],
  activeKey = null,
  onToggle,
  onHover,
  format = (v) => v.toFixed(2),
  signed = true,
  className,
}: LegendRailProps) {
  const shown = items.filter((item) => !hiddenKeys.includes(item.key))

  return (
    <motion.div
      layoutScroll
      className={cn(
        'flex w-full shrink-0 flex-row flex-wrap border-t border-border lg:w-[148px] lg:min-h-0 lg:flex-col lg:flex-nowrap lg:overflow-y-auto lg:border-l lg:border-t-0',
        className,
      )}
    >
      {shown.map((item, i) => (
        <motion.button
          key={item.key}
          aria-pressed={item.key === activeKey}
          type="button"
          layout="position"
          initial={{ opacity: 0, x: 4 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: 0.25,
            delay: i * 0.04,
            layout: { duration: 0.3 },
          }}
          onClick={() => onToggle?.(item.key)}
          onMouseEnter={() => onHover?.(item.key)}
          onMouseLeave={() => onHover?.(null)}
          className={cn(
            'flex w-1/2 shrink-0 items-center gap-2 px-2 text-left hover:bg-bg-panel-raised sm:w-1/4 lg:w-full',
            item.level ? 'h-9' : 'h-7',
            item.key === activeKey && 'bg-bg-panel-raised',
          )}
        >
          <span
            className={cn('w-[3px] shrink-0', item.level ? 'h-6' : 'h-3.5')}
            style={{ background: item.color }}
          />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-label-sm font-semibold text-text-primary">
              {item.key}
            </span>
            {item.level && (
              <span className="tnum truncate text-mono-sm text-text-secondary">{item.level}</span>
            )}
          </span>
          <span
            className={cn(
              'tnum ml-auto text-value-sm',
              signed ? (item.value >= 0 ? 'text-up' : 'text-down') : 'text-text-primary',
            )}
          >
            {format(item.value)}
          </span>
        </motion.button>
      ))}
    </motion.div>
  )
}
