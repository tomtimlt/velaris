import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { motion, useReducedMotion } from 'framer-motion'
import { Search, TowerControl, SatelliteDish } from 'lucide-react'
import { pageTitleForPath } from '@/lib/nav'
import { cn } from '@/lib/utils'
import AlertBell from '@/components/AlertBell'
import PresetMenu from '@/components/PresetMenu'
import { useLocalState } from '@/components/macro/hooks'

interface SessionCity {
  label: string
  timeZone: string
}

const SESSION_CITIES: SessionCity[] = [
  { label: 'PAR', timeZone: 'Europe/Paris' },
  { label: 'LON', timeZone: 'Europe/London' },
  { label: 'NYC', timeZone: 'America/New_York' },
  { label: 'TYO', timeZone: 'Asia/Tokyo' },
]

type SessionState = 'open' | 'pre' | 'closed'

const timeFormatters = new Map<string, Intl.DateTimeFormat>()
const dayFormatters = new Map<string, Intl.DateTimeFormat>()

function formatterFor(map: Map<string, Intl.DateTimeFormat>, timeZone: string, options: Intl.DateTimeFormatOptions) {
  let fmt = map.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', { timeZone, ...options })
    map.set(timeZone, fmt)
  }
  return fmt
}

function localTime(timeZone: string, date: Date): string {
  return formatterFor(timeFormatters, timeZone, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date)
}

function localHourAndDay(timeZone: string, date: Date): { hour: number; weekday: string } {
  const parts = formatterFor(dayFormatters, timeZone, {
    hour: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(date)
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? ''
  return { hour, weekday }
}

function sessionState(timeZone: string, date: Date): SessionState {
  const { hour, weekday } = localHourAndDay(timeZone, date)
  if (weekday === 'Sat' || weekday === 'Sun') return 'closed'
  if (hour >= 8 && hour < 17) return 'open'
  if (hour === 7 || hour === 17) return 'pre'
  return 'closed'
}

const SESSION_DOT: Record<SessionState, string> = {
  open: 'bg-up',
  pre: 'bg-warn',
  closed: 'bg-text-disabled',
}

/** Glowing accent thumb that glides between the two mode buttons (shared layoutId). */
function ModeThumb() {
  const reduce = useReducedMotion()
  return (
    <motion.span
      layoutId="topbar-mode-thumb"
      className="absolute inset-0 rounded bg-accent-solid"
      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 36, mass: 0.9 }}
    />
  )
}

export default function Topbar() {
  const location = useLocation()
  const navigate = useNavigate()
  const title = pageTitleForPath(location.pathname)
  const [lastTerminal, setLastTerminal] = useLocalState('nav:last-terminal', '/')
  const [now, setNow] = useState(() => new Date())
  const onMonitor = location.pathname === '/monitor'

  useEffect(() => {
    if (location.pathname !== '/monitor') setLastTerminal(location.pathname || '/')
  }, [location.pathname, setLastTerminal])

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const goTerminal = () => {
    const to = lastTerminal && lastTerminal !== '/monitor' ? lastTerminal : '/'
    navigate(to)
  }

  const utcTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(now)

  const openPalette = () => window.dispatchEvent(new CustomEvent('macro:open-palette'))

  const modeButton = (active: boolean) =>
    cn(
      'relative flex h-7 items-center gap-1.5 rounded px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors duration-150',
      active ? 'text-white' : 'text-text-muted hover:text-text-secondary',
    )

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border ui-glass-soft px-3">
      <div className="flex shrink-0 rounded-md bg-bg-input p-0.5">
        <button type="button" title="Terminal" onClick={goTerminal} className={modeButton(!onMonitor)}>
          {!onMonitor && <ModeThumb />}
          <TowerControl size={13} strokeWidth={2} className="relative z-10 shrink-0" />
          <span className="relative z-10 hidden sm:inline">Terminal</span>
        </button>
        <button
          type="button"
          title="Monitor"
          onClick={() => navigate('/monitor')}
          className={modeButton(onMonitor)}
        >
          {onMonitor && <ModeThumb />}
          <SatelliteDish size={13} strokeWidth={2} className="relative z-10 shrink-0" />
          <span className="relative z-10 hidden sm:inline">Monitor</span>
        </button>
      </div>

      <div className="h-4 w-px shrink-0 bg-border-strong" />

      <h1 className="min-w-0 shrink truncate font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-text-secondary">
        {title}
      </h1>

      <button
        type="button"
        onClick={openPalette}
        className="ml-auto hidden h-8 w-72 items-center gap-2 rounded-md border border-border bg-bg-input px-2.5 text-left text-[12px] text-text-muted transition-colors duration-100 hover:border-border-strong md:flex"
      >
        <Search size={13} strokeWidth={2} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">Symbol or page</span>
        <kbd className="rounded-sm bg-bg-panel-raised px-1.5 py-0.5 font-mono text-[9px] uppercase text-text-muted">
          Ctrl K
        </kbd>
      </button>

      <AlertBell />
      <PresetMenu />

      <div className="hidden shrink-0 items-center gap-3 xl:flex">
        {SESSION_CITIES.map((city) => {
          const state = sessionState(city.timeZone, now)
          return (
            <div key={city.label} className="flex items-center gap-1.5">
              <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-text-disabled">
                {city.label}
              </span>
              <span className="tnum text-[11px] font-medium text-text-secondary">
                {localTime(city.timeZone, now)}
              </span>
              <span className={cn('block h-1 w-1 rounded-full', SESSION_DOT[state])} />
            </div>
          )
        })}
        <span className="tnum font-mono text-[10px] text-text-muted">{utcTime} UTC</span>
      </div>
    </header>
  )
}
