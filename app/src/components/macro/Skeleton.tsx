import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'

/**
 * Square shimmer block — macro-overview.md §7.
 * 1.5s linear gradient sweep, disabled under reduced motion.
 */
export default function Skeleton({ className }: { className?: string }) {
  const reduce = useReducedMotion()
  return (
    <div className={cn('relative overflow-hidden rounded-md bg-bg-input', className)}>
      {!reduce && (
        <motion.div
          className="absolute inset-y-0 w-1/2"
          style={{
            background:
              'linear-gradient(90deg, rgba(209,212,220,0) 0%, rgba(209,212,220,0.07) 50%, rgba(209,212,220,0) 100%)',
          }}
          initial={{ x: '-100%' }}
          animate={{ x: '200%' }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
        />
      )}
    </div>
  )
}
