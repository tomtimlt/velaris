import type { ReactNode } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface DropdownProps {
  /** Text shown on the closed trigger. */
  label: ReactNode
  children: ReactNode
  align?: 'start' | 'center' | 'end'
  /** Fixed trigger width; omit to size to content. */
  width?: number
  contentWidth?: number
  disabled?: boolean
  className?: string
  /** No border/fill on the trigger — blends into the surrounding surface. */
  ghost?: boolean
  onOpenChange?: (open: boolean) => void
}

/**
 * Shared shell for every dropdown: a bordered trigger with a chevron and a
 * flat popover panel. Radix handles positioning, focus and click-outside;
 * the shadcn wrappers are bypassed so the styling stays in one place.
 */
export default function Dropdown({
  label,
  children,
  align = 'end',
  width,
  contentWidth,
  disabled,
  className,
  ghost,
  onOpenChange,
}: DropdownProps) {
  return (
    <Popover.Root onOpenChange={onOpenChange}>
      <Popover.Trigger asChild disabled={disabled}>
        <button
          type="button"
          style={width ? { width } : undefined}
          className={cn(
            'flex h-7 items-center justify-between gap-2 rounded-md px-2 text-mono-sm text-text-primary transition-colors duration-150 active:scale-[0.98]',
            ghost
              ? 'border border-transparent'
              : 'border border-border-strong bg-bg-input',
            disabled
              ? 'cursor-not-allowed text-text-disabled'
              : ghost
                ? 'hover:bg-bg-input/60'
                : 'hover:border-text-secondary hover:bg-bg-panel-raised',
            className,
          )}
        >
          <span className="truncate">{label}</span>
          <ChevronDown size={12} strokeWidth={1.5} className="shrink-0 text-text-secondary" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={2}
          style={contentWidth ? { width: contentWidth } : undefined}
          className="z-50 max-h-[320px] min-w-[160px] overflow-y-auto rounded-xl ui-glass py-1"
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** One selectable row inside a dropdown. */
export function DropdownItem({
  active,
  onSelect,
  children,
  trailing,
}: {
  active?: boolean
  onSelect?: () => void
  children: ReactNode
  trailing?: ReactNode
}) {
  return (
    <Popover.Close asChild>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          'flex h-8 w-full items-center gap-2 px-3 text-left text-label-sm transition-colors duration-150',
          active ? 'bg-accent/15 text-text-primary' : 'text-text-secondary hover:bg-bg-panel-raised hover:text-text-primary',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{children}</span>
        {trailing}
      </button>
    </Popover.Close>
  )
}

/** Section heading inside a dropdown. */
export function DropdownLabel({ children }: { children: ReactNode }) {
  return (
    <div className="px-3 pb-1 pt-2 text-section-label uppercase text-text-secondary">{children}</div>
  )
}
