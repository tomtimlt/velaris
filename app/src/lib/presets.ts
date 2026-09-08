import { useEffect, useState } from 'react'
import { trpc } from '@/providers/trpc'

export type Preset = {
  id: string
  name: string
  /** Nav item paths (src/lib/nav.ts) hidden while the preset is applied. */
  hiddenPaths: string[]
  createdAt: string
}

const KEY = 'app:active-preset'
const EVENT = 'app:active-preset'

function readActiveId(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function setActivePreset(id: string | null): void {
  if (id) localStorage.setItem(KEY, id)
  else localStorage.removeItem(KEY)
  window.dispatchEvent(new Event(EVENT))
}

/**
 * Saved view presets. The list lives on the server; which one is applied is
 * per-browser state, so switching never waits on a round trip.
 */
export function usePresets() {
  const query = trpc.presets.list.useQuery(undefined, { staleTime: 60_000 })
  const [activeId, setLocalActiveId] = useState(readActiveId)

  useEffect(() => {
    const on = () => setLocalActiveId(readActiveId())
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])

  const presets: Preset[] = query.data ?? []
  const active = presets.find((p) => p.id === activeId) ?? presets[0] ?? null
  const hidden = new Set(active?.hiddenPaths ?? [])

  return { query, presets, active, hidden }
}
