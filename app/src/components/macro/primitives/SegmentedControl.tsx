import { cn } from '@/lib/utils'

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
              'flex h-7 items-center rounded-md px-2.5 text-[12px] font-medium transition-colors duration-150',
              active && 'ui-segment-active',
              !active && !opt.disabled && 'text-text-secondary hover:text-text-primary',
              opt.disabled && 'cursor-not-allowed text-text-disabled',
            )}
          >
            {opt.label}
          </button>
        )
      })}
    </span>
  )
}
