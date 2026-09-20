import type { ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  children: ReactNode
  /** Footer row, typically actions. */
  footer?: ReactNode
  className?: string
}

/** Centred flat dialog — the asset picker. */
export default function Modal({
  open,
  onOpenChange,
  title,
  children,
  footer,
  className,
}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            'fixed left-1/2 top-1/2 z-50 flex max-h-[80vh] w-[min(640px,92vw)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl ui-glass',
            className,
          )}
        >
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-4">
            <Dialog.Title className="ui-panel-title">
              {title}
            </Dialog.Title>
            <Dialog.Close className="flex h-7 w-7 items-center justify-center rounded-lg text-text-secondary transition-colors duration-150 hover:bg-bg-panel-raised hover:text-text-primary">
              <X size={14} strokeWidth={1.5} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
          {footer && (
            <div className="flex h-12 shrink-0 items-center justify-end gap-2 border-t border-border px-4">
              {footer}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Flat action button matching the Panel retry button. */
export function ActionButton({
  children,
  onClick,
  variant = 'ghost',
  className,
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'ghost' | 'primary'
  className?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex h-8 items-center px-4 text-label-sm transition-colors duration-150',
        variant === 'primary'
          ? 'rounded-lg bg-accent-solid text-white hover:bg-accent-solid-hover'
          : 'rounded-lg bg-bg-input text-text-primary hover:bg-border-strong',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      {children}
    </button>
  )
}
