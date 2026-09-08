import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Signature easing for bars / gauge / marker (design.md §6). */
export const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number]

/** Staggered entrance shared by every page grid cell and list row. */
export function entrance(index: number) {
  return {
    initial: { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.25, delay: index * 0.06, ease: 'easeOut' as const },
  }
}

const updatedFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** "HH:MM" for the panel header stamp. Accepts epoch ms or ISO string. */
export function formatUpdated(at?: string | number | null): string | null {
  if (at == null) return null
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return null
  return updatedFmt.format(d)
}

/** Signed value with explicit + / - and fixed decimals. */
export function formatSigned(v: number, digits = 2): string {
  // Zero carries no direction, so it takes no sign: "+0.0 bps" claims a move
  // upward that the number itself denies. Rounding is applied before the
  // test, so a value that displays as zero is signed as zero too.
  const rounded = Number(v.toFixed(digits))
  if (rounded === 0) return (0).toFixed(digits)
  return `${rounded > 0 ? '+' : '-'}${Math.abs(rounded).toFixed(digits)}`
}

/** Returns true for 150ms whenever `value` changes (skips first render). */
export function useFlash(value: unknown): boolean {
  const [flash, setFlash] = useState(false)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const on = window.setTimeout(() => setFlash(true), 0)
    const off = window.setTimeout(() => setFlash(false), 150)
    return () => {
      window.clearTimeout(on)
      window.clearTimeout(off)
    }
  }, [value])
  return flash
}

/**
 * Element measurement for the hand-rolled SVG charts.
 *
 * The size is seeded synchronously from the layout box before paint, then kept
 * up to date by a ResizeObserver. Seeding matters because ResizeObserver
 * callbacks are delivered during the rendering steps, which a backgrounded tab
 * does not run — without it a chart mounted in a hidden tab measures 0x0 and
 * renders nothing until the tab is focused.
 */
export function useMeasure<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const apply = (width: number, height: number) =>
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))

    const box = el.getBoundingClientRect()
    apply(box.width, box.height)

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect) apply(rect.width, rect.height)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}
