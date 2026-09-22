import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import * as Dialog from '@radix-ui/react-dialog'
import { Search } from 'lucide-react'
import { trpc } from '@/providers/trpc'
import { cn } from '@/lib/utils'
import { navSections } from '@/lib/nav'
import { useProMode } from '@/lib/proMode'
import { setPreference } from '@/components/macro/hooks'

type Command = {
  id: string
  label: string
  /** Grouping caption in the list. */
  section: string
  hint?: string
  run: () => void
}

/** Where an instrument key can be opened, and the preference that targets it. */
const INSTRUMENT_TARGETS: { path: string; label: string; prefKey: string }[] = [
  { path: '/seasonality', label: 'Seasonality', prefKey: 'macro:seasonality:asset' },
  { path: '/asset-correlation', label: 'Correlation', prefKey: 'macro:correlation:base' },
]

/**
 * Keyboard-first navigation, opened with Ctrl/Cmd-K.
 *
 * A terminal is used at speed: reaching an instrument should not require
 * finding a page, then a dropdown, then scrolling a list.
 */
export default function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const [proMode] = useProMode()
  const listRef = useRef<HTMLDivElement>(null)

  // Catalogues are small and cached; fetched once so instrument search works.
  const assets = trpc.correlation.assets.useQuery(undefined, { staleTime: 60 * 60_000 })
  const contracts = trpc.positioning.contracts.useQuery(undefined, { staleTime: 60 * 60_000 })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    const onRequest = () => setOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('macro:open-palette', onRequest)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('macro:open-palette', onRequest)
    }
  }, [])

  const commands = useMemo<Command[]>(() => {
    const out: Command[] = [
      {
        id: 'nav-/monitor',
        label: 'Monitor',
        section: 'Pages',
        run: () => navigate('/monitor'),
      },
      ...navSections(proMode)
        .flatMap((s) => s.items)
        .map((item) => ({
          id: `nav-${item.path}`,
          label: item.label,
          section: 'Pages',
          run: () => navigate(item.path),
        })),
    ]

    for (const asset of assets.data?.assets ?? []) {
      for (const target of INSTRUMENT_TARGETS) {
        out.push({
          id: `${target.path}-${asset.key}`,
          label: asset.label,
          section: target.label,
          hint: asset.key,
          run: () => {
            setPreference(target.prefKey, asset.key)
            navigate(target.path)
          },
        })
      }
    }

    for (const pair of contracts.data?.dmx ?? []) {
      out.push({
        id: `dmx-${pair}`,
        label: pair,
        section: 'DMX',
        run: () => {
          setPreference('macro:dmx:pair', pair)
          navigate('/dmx')
        },
      })
    }

    for (const contract of contracts.data?.cot ?? []) {
      out.push({
        id: `cot-${contract}`,
        label: contract,
        section: 'COT',
        run: () => {
          setPreference('macro:cot:open', contract)
          navigate('/cot')
        },
      })
    }

    return out
  }, [assets.data, contracts.data, navigate, proMode])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands.filter((c) => c.section === 'Pages')
    return commands
      .filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.hint?.toLowerCase().includes(q) ||
          c.section.toLowerCase().includes(q),
      )
      // Prefix matches first — typing "eur" should surface EUR before EURUSD.
      .sort((a, b) => {
        const ap = a.label.toLowerCase().startsWith(q) ? 0 : 1
        const bp = b.label.toLowerCase().startsWith(q) ? 0 : 1
        return ap - bp
      })
      .slice(0, 40)
  }, [commands, query])

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const close = () => {
    setOpen(false)
    setQuery('')
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const cmd = results[active]
      if (cmd) {
        cmd.run()
        close()
      }
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px]" />
        <Dialog.Content
          onKeyDown={onKeyDown}
          className="fixed left-1/2 top-[15%] z-50 flex max-h-[65vh] w-[min(560px,92vw)] -translate-x-1/2 flex-col overflow-hidden rounded-lg ui-glass"
        >
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
            <Search size={16} strokeWidth={1.75} className="shrink-0 text-text-muted" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                // A new query means a new result set — highlight its first row.
                setActive(0)
              }}
              placeholder="Search ticker or jump to a page"
              className="min-w-0 flex-1 bg-transparent text-[14px] text-text-primary outline-none placeholder:text-text-muted"
            />
            <kbd className="shrink-0 rounded-sm bg-bg-input px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
              ESC
            </kbd>
          </div>

          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto py-1">
            {results.length === 0 && (
              <div className="px-3 py-4 text-body text-text-secondary">No match.</div>
            )}
            {results.map((cmd, i) => (
              <button
                key={cmd.id}
                type="button"
                data-active={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => {
                  cmd.run()
                  close()
                }}
                className={cn(
                  'flex h-9 w-full items-center gap-2 rounded-md px-3 text-left transition-colors duration-100',
                  i === active ? 'bg-accent/15 text-text-primary' : 'text-text-secondary',
                )}
              >
                <span className="min-w-0 flex-1 truncate text-body">{cmd.label}</span>
                {cmd.hint && cmd.hint !== cmd.label && (
                  <span className="shrink-0 text-mono-sm text-text-muted">{cmd.hint}</span>
                )}
                <span className="shrink-0 text-mono-sm uppercase text-text-muted">
                  {cmd.section}
                </span>
              </button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
