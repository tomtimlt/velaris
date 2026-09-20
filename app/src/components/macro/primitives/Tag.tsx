import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Tone = 'neutral' | 'up' | 'down' | 'warn' | 'accent' | 'solid-down'

const TONES: Record<Tone, string> = {
  neutral: 'bg-bg-input text-text-secondary',
  up: 'bg-up-dim text-up',
  down: 'bg-down-dim text-down',
  warn: 'bg-warn text-bg-app',
  accent: 'bg-accent-dim text-accent',
  'solid-down': 'bg-down text-white',
}

/** Small inline label: currency codes, impact levels, asset chips, status. */
export default function Tag({
  tone = 'neutral',
  children,
  className,
  onClick,
  title,
}: {
  tone?: Tone
  children: ReactNode
  className?: string
  onClick?: () => void
  title?: string
}) {
  const Comp = onClick ? 'button' : 'span'
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      title={title}
      className={cn(
        'flex h-5 shrink-0 items-center rounded-md px-1.5 text-mono-sm font-semibold uppercase',
        TONES[tone],
        onClick && 'transition-[transform,filter] duration-150 hover:brightness-125 active:scale-[0.98]',
        className,
      )}
    >
      {children}
    </Comp>
  )
}
