import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { formatSigned } from '@/components/macro/utils'
import type { TapeQuote } from './shared'

export default function FxTape({ quotes, live }: { quotes: TapeQuote[]; live: boolean }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [duration, setDuration] = useState(40)

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const measure = () => {
      const half = el.scrollWidth / 2
      if (half > 0) setDuration(Math.max(half / 60, 8))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [quotes])

  const items = quotes.filter((q) => q.price != null)
  const seq = (key: string) => (
    <div className="flex shrink-0 items-center" aria-hidden={key === 'b'}>
      {items.map((q) => {
        const up = (q.changePct ?? 0) >= 0
        return (
          <div key={`${key}-${q.pair}`} className="inline-flex items-center gap-2 px-4">
            <span className="text-[11px] font-semibold text-text-primary">{q.pair}</span>
            <span className="tnum text-[11px] text-text-primary">{q.price?.toFixed(q.pair.includes('JPY') ? 3 : 5)}</span>
            <span className={cn('tnum text-[11px]', up ? 'text-up' : 'text-down')}>
              {up ? '▲' : '▼'} {formatSigned(q.changePct ?? 0, 2)}%
            </span>
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="flex h-8 shrink-0 items-stretch border-t border-border bg-bg-app">
      <div className="flex shrink-0 items-center gap-1.5 border-r border-border px-3">
        <span className={cn('h-1.5 w-1.5', live ? 'bg-up' : 'bg-down')} />
        <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-text-secondary">FX</span>
      </div>
      <div className="ticker-viewport relative flex min-w-0 flex-1 items-center overflow-hidden">
        <div
          ref={trackRef}
          className="ticker-track"
          style={{ animationDuration: `${duration}s` }}
        >
          {seq('a')}
          {seq('b')}
        </div>
      </div>
    </div>
  )
}
