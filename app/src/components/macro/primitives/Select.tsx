import { Check } from 'lucide-react'
import { useMemo, useState } from 'react'
import Dropdown, { DropdownItem, DropdownLabel } from './Dropdown'
import SearchInput from './SearchInput'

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
  ghost?: boolean
  searchable?: boolean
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
  ghost,
  searchable,
}: SelectProps<T>) {
  const [query, setQuery] = useState('')
  const current = options.find((o) => o.value === value)
  const needle = query.trim().toLowerCase()
  const filtered = useMemo(
    () =>
      needle
        ? options.filter(
            (o) =>
              o.label.toLowerCase().includes(needle) || o.value.toLowerCase().includes(needle),
          )
        : options,
    [options, needle],
  )
  const groups = [...new Set(filtered.map((o) => o.group).filter(Boolean))] as string[]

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
      ghost={ghost}
      onOpenChange={(open) => {
        if (!open) setQuery('')
      }}
    >
      {searchable && (
        <div className="px-2 pb-1 pt-1" onClick={(e) => e.stopPropagation()}>
          <SearchInput value={query} onChange={setQuery} placeholder="Search" autoFocus />
        </div>
      )}
      {filtered.length === 0 ? (
        <div className="px-3 py-2 text-label-sm text-text-muted">No match</div>
      ) : groups.length > 0
        ? groups.map((g) => (
            <div key={g}>
              <DropdownLabel>{g}</DropdownLabel>
              {filtered.filter((o) => o.group === g).map(renderOption)}
            </div>
          ))
        : filtered.map(renderOption)}
    </Dropdown>
  )
}
