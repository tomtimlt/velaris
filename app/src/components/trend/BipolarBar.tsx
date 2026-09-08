import { cn } from '@/lib/utils'

/** Centered at 0: red fills left, green fills right. Value in −100…+100. */
export function BipolarBar({
  value,
  className,
}: {
  value: number
  className?: string
}) {
  const pct = Math.min(100, Math.abs(value)) / 2
  return (
    <div className={cn('relative h-1 w-full bg-bg-input', className)}>
      <div className="absolute inset-y-0 left-1/2 w-px bg-border-strong" />
      {value >= 0 ? (
        <div className="absolute inset-y-0 left-1/2 bg-up" style={{ width: `${pct}%` }} />
      ) : (
        <div className="absolute inset-y-0 bg-down" style={{ right: '50%', width: `${pct}%` }} />
      )}
    </div>
  )
}
