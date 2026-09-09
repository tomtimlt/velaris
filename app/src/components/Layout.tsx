import { Outlet, useLocation } from 'react-router'
import Navbar from '@/components/Navbar'
import Topbar from '@/components/Topbar'
import NewsTicker from '@/components/NewsTicker'
import CommandPalette from '@/components/CommandPalette'
import { cn } from '@/lib/utils'

/**
 * Application shell.
 * 100dvh, no page-level scroll: fixed sidebar, 48px topbar, ticker,
 * only the content area scrolls.
 *
 * /monitor fills the content pane (no padding, no inner scroll).
 * /monitor and /macro-world keep the previous Bloomberg look via
 * `.theme-bloomberg` — the rest of the terminal follows Trading Terminal.
 */
export default function Layout() {
  const { pathname } = useLocation()
  const bleed = pathname === '/monitor' || pathname === '/chart'
  const legacy = pathname === '/monitor' || pathname === '/macro-world'

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-bg-app">
      <Navbar />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Topbar />
        <NewsTicker />
          <main
            className={cn(
              'flex min-h-0 flex-1 flex-col',
              bleed ? 'overflow-hidden p-0' : legacy ? 'overflow-y-auto p-4' : 'overflow-y-auto p-3',
              legacy && 'theme-bloomberg',
            )}
          >
          <Outlet />
        </main>
      </div>
      <CommandPalette />
    </div>
  )
}
