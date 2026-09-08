import { cn } from '@/lib/utils'

export interface NumberInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  /** Trailing unit, e.g. "%". */
  suffix?: string
  step?: string
  className?: string
}

/**
 * Flat numeric field matching SearchInput's chrome.
 *
 * Holds a string rather than a number so a half-typed "1." or an emptied
 * field stays exactly as typed — coercing on every keystroke fights the user
 * mid-entry. The caller parses when it needs a number.
 */
export default function NumberInput({
  value,
  onChange,
  placeholder,
  suffix,
  step = 'any',
  className,
}: NumberInputProps) {
  return (
    <div
      className={cn(
        'flex h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-input px-2.5 focus-within:border-accent/50 focus-within:ring-1 focus-within:ring-accent/40',
        className,
      )}
    >
      <input
        type="number"
        inputMode="decimal"
        step={step}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="tnum min-w-0 flex-1 bg-transparent text-body text-text-primary outline-none placeholder:text-text-muted [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      {suffix && <span className="shrink-0 text-label-sm text-text-secondary">{suffix}</span>}
    </div>
  )
}
