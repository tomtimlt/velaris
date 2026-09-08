import { motion, useReducedMotion } from 'framer-motion'
import { ArrowDown, ArrowUp, MoveRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ArrowDir = 'up' | 'down' | 'flat'

interface ArrowMarkProps {
  dir: ArrowDir
  size?: number
  className?: string
}

const ICONS = { up: ArrowUp, down: ArrowDown, flat: MoveRight } as const

/**
 * Direction indicator — green up, red down, orange flat. Springs in on mount.
 */
export default function ArrowMark({ dir, size = 12, className }: ArrowMarkProps) {
  const reduce = useReducedMotion()
  const Icon = ICONS[dir]
  return (
    <motion.span
      initial={reduce ? false : { scale: 0.3, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 20 }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        dir === 'up' && 'text-up',
        dir === 'down' && 'text-down',
        dir === 'flat' && 'text-warn',
        className,
      )}
      aria-hidden
    >
      <Icon size={size} strokeWidth={2.5} />
    </motion.span>
  )
}
