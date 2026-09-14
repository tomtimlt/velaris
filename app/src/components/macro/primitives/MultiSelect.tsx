import { cn } from '@/lib/utils'
import Dropdown, { DropdownItem, DropdownLabel } from './Dropdown'
import type { SelectOption } from './Select'

export interface MultiSelectProps<T extends string = string> {
  options: SelectOption<T>[]
  /** Currently selected values. */
  value: T[]
  onChange: (value: T[]) => void
  /** Noun shown in the trigger, e.g. "ASSETS" -> "ASSETS (3/4)". */
  noun: string
  /** Refuse to deselect the last remaining option. */
  minSelected?: number
  width?: number
  contentWidth?: number
  className?: string
  ghost?: boolean
}

/**
 * Multi-choice dropdown whose trigger shows a selected/total count.
 * Used by the volatility panels to pick which assets are plotted.
 */
export default function MultiSelect<T extends string = string>({
  options,
  value,
  onChange,
  noun,
  minSelected = 1,
  width,
  contentWidth,
  className,
  ghost,
}: MultiSelectProps<T>) {
  const toggle = (v: T) => {
    const next = value.includes(v) ? value.filter((x) => x !== v) : [...value, v]
    if (next.length < minSelected) return
    onChange(next)
  }

  const groups = [...new Set(options.map((o) => o.group).filter(Boolean))] as string[]

  const renderOption = (opt: SelectOption<T>) => {
    const on = value.includes(opt.value)
    if (opt.disabled) {
      return (
        <div
          key={opt.value}
          title={opt.title}
          className="flex h-7 w-full items-center gap-2 px-3 text-label-sm text-text-disabled"
        >
          <span className="min-w-0 flex-1 truncate">{opt.label}</span>
          <span className="h-3 w-3 shrink-0 rounded-sm border border-border" />
        </div>
      )
    }
    return (
      <DropdownItem
        key={opt.value}
        active={on}
        onSelect={() => toggle(opt.value)}
        trailing={
          <span
            className={cn(
              'h-3 w-3 shrink-0 rounded-sm border',
              on ? 'border-accent bg-accent' : 'border-border-strong',
            )}
          />
        }
      >
        {opt.label}
      </DropdownItem>
    )
  }

  const selectable = options.filter((o) => !o.disabled).length

  return (
    <Dropdown
      label={`${noun} (${value.length}/${selectable})`}
      width={width}
      contentWidth={contentWidth}
      className={className}
      ghost={ghost}
    >
      {groups.length > 0
        ? groups.map((g) => (
            <div key={g}>
              <DropdownLabel>{g}</DropdownLabel>
              {options.filter((o) => o.group === g).map(renderOption)}
            </div>
          ))
        : options.map(renderOption)}
    </Dropdown>
  )
}
