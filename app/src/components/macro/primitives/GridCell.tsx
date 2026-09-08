import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { entrance } from '../utils'

export interface GridCellProps {
  /** Stagger position. */
  index: number
  /** Column span classes, e.g. "col-span-12 lg:col-span-6". */
  span?: string
  /** Minimum height below the lg breakpoint, e.g. "min-h-[340px]". */
  minH?: string
  children: ReactNode
  className?: string
}

/**
 * One cell of a page grid: handles the stagger, the column span and the
 * mobile-vs-desktop height rules so pages stay declarative.
 */
export default function GridCell({
  index,
  span = 'col-span-12',
  minH = 'min-h-[340px]',
  children,
  className,
}: GridCellProps) {
  return (
    <motion.div
      {...entrance(index)}
      className={cn('flex min-w-0 flex-col lg:min-h-0', span, minH, className)}
    >
      {children}
    </motion.div>
  )
}
