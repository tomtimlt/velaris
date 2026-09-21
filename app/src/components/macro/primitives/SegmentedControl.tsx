import { useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'

const thumbSpring = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 36,
  mass: 0.9,
}

export interface SegmentOption<T extends string | number = string> {
  value: T
  label: string
  /** Rendered greyed out and unclickable. */
  disabled?: boolean
  title?: string
}

export interface SegmentedControlProps<T extends string | number = string> {
  options: SegmentOption<T>[]
  value: T
  onChange?: (value: T) => void
  className?: string
}

/**
 * Compact inline switch for ranges and modes (7D / 30D, BARS / LINE).
 * Sits in a Panel's `meta` slot.
 */
export default function SegmentedControl<T extends string | number = string>({
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  const reduce = useReducedMotion()
  // Per-instance id: two SegmentedControls on one page must not share a thumb,
  // or `layoutId` would fly the cursor across the screen between them.
  const thumbId = useId()
  return (
    <span className={cn('flex rounded-lg bg-bg-input p-0.5', className)}>
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.title}
            disabled={opt.disabled}
            onClick={() => !opt.disabled && onChange?.(opt.value)}
            className={cn(
              'relative isolate flex h-7 items-center rounded-md px-2.5 text-[12px] font-medium transition-colors duration-150 active:scale-[0.98]',
              active && 'font-semibold text-white',
              !active && !opt.disabled && 'text-text-secondary hover:text-text-primary',
              opt.disabled && 'cursor-not-allowed text-text-disabled',
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-thumb-${thumbId}`}
                className="ui-segment-active absolute inset-0 rounded-md"
                transition={reduce ? { duration: 0 } : thumbSpring}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        )
      })}
    </span>
  )
}
