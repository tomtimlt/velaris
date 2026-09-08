import { cn } from '@/lib/utils'
import { formatSigned, useFlash } from '../utils'

export interface DeltaProps {
  value: number
  digits?: number
  suffix?: string
  /** Highlight the background briefly whenever the value changes. */
  flash?: boolean
  /** Treat 0 as neutral rather than positive. */
  neutralZero?: boolean
  size?: 'sm' | 'md'
  className?: string
}

/**
 * Signed numeric value coloured by direction, with an optional change flash.
 * The single place up/down colouring is decided.
 */
export default function Delta({
  value,
  digits = 2,
  suffix = '%',
  flash = false,
  neutralZero = false,
  size = 'sm',
  className,
}: DeltaProps) {
  const flashing = useFlash(flash ? value : null)
  const dir = neutralZero && value === 0 ? 'flat' : value >= 0 ? 'up' : 'down'
  return (
    <span
      className={cn(
        'tnum px-1',
        size === 'md' ? 'text-value-md' : 'text-value-sm',
        dir === 'up' && 'text-up',
        dir === 'down' && 'text-down',
        dir === 'flat' && 'text-text-secondary',
        flashing && (dir === 'up' ? 'bg-up-dim' : dir === 'down' ? 'bg-down-dim' : 'bg-bg-input'),
        className,
      )}
    >
      {formatSigned(value, digits)}
      {suffix}
    </span>
  )
}
