import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { EASE } from '../utils'

/** Mid-scale reference for SplitColumns — always half the plot, even at 0/0. */
const SPLIT_MARKER_PCT = 50

/** Single-value progress bar — driver weights, probability rows. */
export function Meter({
  value,
  max = 100,
  color = 'bg-accent',
  delay = 0,
  className,
}: {
  value: number
  max?: number
  /** Tailwind background class — must be a literal for JIT. */
  color?: string
  delay?: number
  className?: string
}) {
  const reduce = useReducedMotion()
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-bg-input', className)}>
      <motion.div
        className={cn('h-full', color)}
        initial={reduce ? false : { width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.6, delay, ease: EASE }}
      />
    </div>
  )
}

/**
 * Short/long split in one track: red from the left, green filling the rest.
 * Used by every positioning row (COT, DMX, AI Bias, Direction Overview).
 */
export function SplitBar({
  short,
  delay = 0,
  height = 'h-2',
  className,
}: {
  /** Short share in percent; long is the remainder. */
  short: number
  delay?: number
  height?: string
  className?: string
}) {
  const reduce = useReducedMotion()
  const pct = Math.max(0, Math.min(100, short))
  return (
    <div className={cn('flex w-full overflow-hidden rounded-full bg-bg-input', height, className)}>
      <motion.div
        className="h-full bg-down"
        initial={reduce ? false : { width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.6, delay, ease: EASE }}
      />
      <motion.div
        className="h-full bg-up"
        initial={reduce ? false : { width: 0 }}
        animate={{ width: `${100 - pct}%` }}
        transition={{ duration: 0.6, delay, ease: EASE }}
      />
    </div>
  )
}

/**
 * Bar growing from a left baseline, coloured by sign — the correlation list.
 * `value` is expected in [-100, 100].
 */
export function DivergingBar({
  value,
  delay = 0,
  className,
}: {
  value: number
  delay?: number
  className?: string
}) {
  const reduce = useReducedMotion()
  const pct = Math.max(0, Math.min(100, Math.abs(value)))
  return (
    <div className={cn('h-2.5 w-full', className)}>
      <motion.div
        className={cn('h-full', value >= 0 ? 'bg-up' : 'bg-down')}
        style={{ opacity: 0.55 + (pct / 100) * 0.45 }}
        initial={reduce ? false : { width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.5, delay, ease: EASE }}
      />
    </div>
  )
}

/**
 * The two large opposing columns on the DMX / COT detail pages: a red SHORT
 * column and a green LONG column growing up from a shared baseline, with a
 * dashed marker at the 50% reference.
 */
export function SplitColumns({
  short,
  long,
  shortLabel = 'SHORT',
  longLabel = 'LONG',
  className,
}: {
  short: number
  long: number
  shortLabel?: string
  longLabel?: string
  className?: string
}) {
  const reduce = useReducedMotion()
  const cols = [
    { label: shortLabel, value: short, bar: 'bg-down', text: 'text-down' },
    { label: longLabel, value: long, bar: 'bg-up', text: 'text-up' },
  ]
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-4">
        {cols.map((c, i) => (
          <div key={c.label} className="flex min-h-0 flex-col">
            <div className={cn('text-center text-section-label uppercase', c.text)}>{c.label}</div>
            <div className={cn('tnum mt-1 text-center text-value-lg', c.text)}>
              {c.value.toFixed(0)}%
            </div>
            <div className="relative mt-3 min-h-0 flex-1 overflow-hidden rounded-lg border border-border">
              {i === 0 && (
                <div className="pointer-events-none absolute inset-y-0 -left-[18px] flex flex-col justify-between py-0 text-[9px] leading-none text-text-disabled">
                  <span>100</span>
                  <span>50</span>
                  <span>0</span>
                </div>
              )}
              <motion.div
                className={cn('absolute inset-x-0 bottom-0', c.bar)}
                initial={reduce ? false : { height: 0 }}
                animate={{ height: `${Math.max(0, Math.min(100, c.value))}%` }}
                transition={{ duration: 0.6, delay: i * 0.08, ease: EASE }}
              />
              <div
                className="absolute inset-x-0 border-t border-dashed border-border-strong"
                style={{ bottom: `${SPLIT_MARKER_PCT}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <SplitBar short={short} className="mt-3" />
      <div className="tnum mt-1 flex justify-between text-mono-sm text-text-secondary">
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
    </div>
  )
}
