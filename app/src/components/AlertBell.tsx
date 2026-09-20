import { NavLink } from 'react-router'
import { Bell } from 'lucide-react'
import { trpc } from '@/providers/trpc'
import { pausedOnError } from '@/components/macro/hooks'
import { cn } from '@/lib/utils'

export default function AlertBell() {
  const { data } = trpc.alerts.triggers.useQuery(undefined, {
    refetchInterval: pausedOnError(30_000),
    refetchIntervalInBackground: true,
  })
  const unread = data?.unread ?? 0

  return (
    <NavLink
      to="/alerts"
      aria-label={unread > 0 ? `${unread} triggered alerts` : 'Alerts'}
      title={unread > 0 ? `${unread} triggered alerts` : 'Alerts'}
      className="relative flex h-8 w-8 items-center justify-center rounded-md text-text-muted transition-colors duration-150 hover:bg-bg-input hover:text-text-primary"
    >
      <Bell size={15} strokeWidth={2} className={cn(unread > 0 && 'text-accent')} />
      {unread > 0 && (
        <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-sm bg-down px-0.5 text-[8px] font-bold text-white">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </NavLink>
  )
}
