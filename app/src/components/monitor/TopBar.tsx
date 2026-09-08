import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'
import type { Mode, Projection } from './shared'

function Pill({
  active,
  children,
  onClick,
  disabled,
  title,
}: {
  active?: boolean
  children: string
  onClick?: () => void
  disabled?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'h-6 px-2 text-[11px] font-semibold uppercase tracking-[0.06em]',
        disabled && 'cursor-not-allowed text-text-disabled',
        !disabled && active && 'bg-bg-input text-text-primary',
        !disabled && !active && 'text-text-secondary hover:text-text-primary',
      )}
    >
      {children}
    </button>
  )
}

export default function TopBar({
  mode,
  onMode,
  projection,
  onProjection,
  fly,
  onFly,
  layerGrid,
  panelSwitcher,
}: {
  mode: Mode
  onMode: (m: Mode) => void
  projection: Projection
  onProjection: (p: Projection) => void
  fly: boolean
  onFly: (v: boolean) => void
  layerGrid: ReactNode
  panelSwitcher: ReactNode
}) {
  return (
    <header className="relative z-20 flex h-10 shrink-0 items-center gap-3 border-b border-border bg-bg-panel px-3">
      <div className="flex items-center border border-border">
        <Pill active={mode === 'econ'} onClick={() => onMode('econ')}>Econ</Pill>
        <Pill active={mode === 'news'} onClick={() => onMode('news')}>News</Pill>
      </div>
      <div className="flex items-center border border-border">
        <Pill active={projection === 'globe'} onClick={() => onProjection('globe')}>Globe</Pill>
        <Pill active={projection === 'flat'} onClick={() => onProjection('flat')}>Flat</Pill>
      </div>
      <Pill active={fly} onClick={() => onFly(!fly)}>Fly</Pill>

      <div className="ml-auto flex min-w-0 items-center gap-3">
        {layerGrid}
        {panelSwitcher}
      </div>
    </header>
  )
}
