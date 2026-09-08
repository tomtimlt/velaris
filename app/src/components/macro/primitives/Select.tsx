import { Check } from 'lucide-react'
import Dropdown, { DropdownItem, DropdownLabel } from './Dropdown'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  /** Optional heading this option sits under. */
  group?: string
  /** Listed but not selectable — e.g. an instrument with no data right now. */
  disabled?: boolean
  /** Native tooltip, used to explain why an option is greyed. */
  title?: string
}

export interface SelectProps<T extends string = string> {
  options: SelectOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Shown when the current value matches no option. */
  placeholder?: string
  width?: number
  contentWidth?: number
  disabled?: boolean
  className?: string
}

/** Single-choice dropdown. */
export default function Select<T extends string = string>({
  options,
  value,
  onChange,
  placeholder = 'Select',
  width,
  contentWidth,
  disabled,
  className,
}: SelectProps<T>) {
  const current = options.find((o) => o.value === value)
  const groups = [...new Set(options.map((o) => o.group).filter(Boolean))] as string[]

  const renderOption = (opt: SelectOption<T>) => (
    <DropdownItem
      key={opt.value}
      active={opt.value === value}
      onSelect={() => onChange(opt.value)}
      trailing={
        opt.value === value ? <Check size={12} strokeWidth={2} className="text-accent" /> : null
      }
    >
      {opt.label}
    </DropdownItem>
  )

  return (
    <Dropdown
      label={current?.label ?? placeholder}
      width={width}
      contentWidth={contentWidth}
      disabled={disabled}
      className={className}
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
