import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SearchInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  autoFocus?: boolean
}

/** Flat search field — indicator library, asset picker. */
export default function SearchInput({
  value,
  onChange,
  placeholder = 'Search',
  className,
  autoFocus,
}: SearchInputProps) {
  return (
    <div
      className={cn(
        'flex h-9 items-center gap-2 rounded-lg border border-border bg-bg-input px-2.5 focus-within:border-accent/50 focus-within:ring-1 focus-within:ring-accent/40',
        className,
      )}
    >
      <Search size={13} strokeWidth={1.5} className="shrink-0 text-text-secondary" />
      <input
        type="text"
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-body text-text-primary outline-none placeholder:text-text-muted"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="shrink-0 text-text-secondary transition-colors duration-150 hover:text-text-primary active:scale-[0.98]"
        >
          <X size={13} strokeWidth={1.5} />
        </button>
      )}
    </div>
  )
}
