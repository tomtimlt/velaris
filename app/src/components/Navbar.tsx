import { Fragment } from 'react'
import { NavLink } from 'react-router'
import { ChevronsLeft, ChevronsRight } from 'lucide-react'
import { NAV_SECTIONS } from '@/lib/nav'
import { cn } from '@/lib/utils'
import { useLocalState } from '@/components/macro/hooks'
import { usePresets } from '@/lib/presets'
import BrandMark from '@/components/BrandMark'

export default function Navbar() {
  const [collapsed, setCollapsed] = useLocalState('nav-collapsed', false)
  const { hidden } = usePresets()
  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !hidden.has(item.path)),
  })).filter((section) => section.items.length > 0)

  return (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col overflow-hidden border-r border-border ui-glass-soft transition-[width] duration-200 ease-out',
        collapsed ? 'w-[56px]' : 'w-[204px]',
      )}
    >
      <div
        className={cn(
          'flex h-12 shrink-0 items-center border-b border-border',
          collapsed ? 'justify-center' : 'gap-2.5 px-3',
        )}
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-accent-solid text-white">
          <BrandMark className="h-3.5 w-3.5" />
        </span>
        {!collapsed && (
          <span className="truncate text-[13px] font-bold uppercase tracking-[0.14em] text-text-primary">
            FuckTrader
          </span>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto overflow-x-hidden pb-3">
        {sections.map((section, index) => (
          <Fragment key={section.title}>
            {collapsed ? (
              index > 0 && <div className="mx-3 mb-2 mt-3 h-px bg-border" />
            ) : (
              <div className="mb-1 mt-4 flex items-center gap-2 px-3 first:mt-3">
                <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-text-disabled">
                  {section.title}
                </span>
                <span className="h-px flex-1 bg-border" />
              </div>
            )}
            <ul className={cn('flex flex-col', collapsed && index > 0 && 'mt-2')}>
              {section.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    end={item.path === '/'}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex h-8 items-center gap-2.5 text-nav transition-colors duration-100',
                        collapsed ? 'justify-center px-0' : 'px-3',
                        isActive
                          ? 'text-text-primary'
                          : 'text-text-muted hover:text-text-secondary',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={cn(
                            'absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 bg-accent transition-opacity duration-100',
                            isActive ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                        <item.icon
                          size={15}
                          strokeWidth={2}
                          className={cn(
                            'shrink-0 transition-colors duration-100',
                            isActive
                              ? 'text-accent'
                              : 'text-text-muted group-hover:text-text-secondary',
                          )}
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </Fragment>
        ))}
      </nav>

      <div
        className={cn(
          'flex h-11 shrink-0 items-center border-t border-border',
          collapsed ? 'justify-center py-1' : 'justify-end px-3',
        )}
      >
        <button
          type="button"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => setCollapsed(!collapsed)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-text-muted transition-colors duration-100 hover:bg-bg-input hover:text-text-primary"
        >
          {collapsed ? (
            <ChevronsRight size={14} strokeWidth={2} />
          ) : (
            <ChevronsLeft size={14} strokeWidth={2} />
          )}
        </button>
      </div>
    </aside>
  )
}
