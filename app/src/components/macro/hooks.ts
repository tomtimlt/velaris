import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'

/**
 * State mirrored to localStorage, falling back to memory when unavailable.
 *
 * Same contract as useState, functional updates included, so a panel's
 * configuration survives a reload — a terminal that forgets which instruments
 * you selected is a terminal you reconfigure every morning.
 */
const PREF_EVENT = 'macro:pref-change'

/** Writes a preference and notifies any mounted useLocalState on the same key. */
export function setPreference<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage unavailable
  }
  window.dispatchEvent(new CustomEvent(PREF_EVENT, { detail: key }))
}

export function useLocalState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const read = () => {
    try {
      const raw = window.localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  }

  const [value, setValue] = useState<T>(read)

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // storage unavailable — state stays session-local
    }
  }, [key, value])

  // Lets the command palette retarget a page that is already mounted.
  useEffect(() => {
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== key) return
      setValue(read())
    }
    window.addEventListener(PREF_EVENT, onChange)
    return () => window.removeEventListener(PREF_EVENT, onChange)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return [value, setValue]
}

/** Value that only updates after `delay` ms of quiet — search inputs. */
export function useDebounced<T>(value: T, delay = 200): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(id)
  }, [value, delay])
  return debounced
}

/** Ticks once a second so relative countdowns stay live. */
export function useTicker(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

/** "40d 01h 00m 00s" until `target`, or null once it has passed. Width-stable. */
export function formatCountdown(target: number, now: number): string | null {
  const ms = target - now
  if (ms <= 0) return null
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return d > 0 ? `${pad(d)}d ${pad(h)}h ${pad(m)}m ${pad(sec)}s` : `${pad(h)}h ${pad(m)}m ${pad(sec)}s`
}

/**
 * Counts a number up to `target` on first load and tweens on later updates.
 *
 * Falls back to the exact target when motion is reduced or the document is
 * hidden — a backgrounded tab does not run animation frames, which would
 * otherwise freeze the readout at its starting value.
 */
export function useAnimatedNumber(target: number | undefined, opts: { duration?: number } = {}) {
  const { duration = 0.8 } = opts
  const [display, setDisplay] = useState(0)
  const prev = useRef(0)

  useEffect(() => {
    if (target == null) return
    let cancelled = false

    const snap = () => {
      prev.current = target
      setDisplay(target)
    }

    if (typeof document !== 'undefined' && document.hidden) {
      snap()
      return
    }

    const from = prev.current
    const span = target - from
    if (span === 0) {
      snap()
      return
    }

    const total = (from === 0 ? duration : duration / 2) * 1000
    const start = performance.now()
    let raf = 0

    const step = (t: number) => {
      if (cancelled) return
      const k = Math.min(1, (t - start) / total)
      // easeOutQuint — matches the EASE curve used elsewhere closely enough
      const eased = 1 - Math.pow(1 - k, 5)
      setDisplay(Math.round(from + span * eased))
      if (k < 1) raf = requestAnimationFrame(step)
      else prev.current = target
    }
    raf = requestAnimationFrame(step)

    // Safety net: if frames never arrive (tab hidden mid-flight), land on target.
    const fallback = window.setTimeout(snap, total + 400)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      window.clearTimeout(fallback)
    }
  }, [target, duration])

  return display
}

/**
 * Drop a persisted indicator that doesn't belong to the newly loaded country
 * catalogue. Overview cards come first so the chart lands on a headline series
 * instead of whatever happens to be first in the library.
 */
export function resolveCatalogueSelection(
  selected: string,
  indicatorIds: string[],
  overviewIds: string[] = [],
): string {
  if (indicatorIds.length === 0) return selected
  if (indicatorIds.includes(selected)) return selected
  const fallback = overviewIds.find((id) => indicatorIds.includes(id))
  return fallback ?? indicatorIds[0]
}

/**
 * `refetchInterval` that stops polling once the query has failed.
 *
 * A plain fixed number keeps retrying forever, so a source that is down
 * (rate-limited, offline) cycles the panel skeleton -> error -> skeleton on
 * every tick, which reads as "stuck loading" rather than as a clear failure.
 * The Panel's manual Retry button still works — this only pauses the
 * automatic background polling.
 */
export function pausedOnError(ms: number) {
  return (query: { state: { error: unknown } }) => (query.state.error ? false : ms)
}
