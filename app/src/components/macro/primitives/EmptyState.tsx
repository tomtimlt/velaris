import { cn } from '@/lib/utils'

/** Neutral "nothing to show" message inside a panel body. */
export default function EmptyState({
  message,
  className,
}: {
  message: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 items-center justify-center p-4 text-body text-text-secondary',
        className,
      )}
    >
      {message}
    </div>
  )
}
