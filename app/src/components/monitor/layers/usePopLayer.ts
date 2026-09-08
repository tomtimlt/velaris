import { useEffect, useRef } from 'react'
import { popBand, type MonitorOutputs } from '../shared'
import { useMonitorMap } from '../mapContext'

export function usePopLayer(enabled: boolean, population: MonitorOutputs['countryLayer']['population'] | undefined) {
  const { map, ready } = useMonitorMap()
  const painted = useRef<string[]>([])

  useEffect(() => {
    if (!map || !ready) return
    const clear = () => {
      for (const iso of painted.current) {
        try {
          map.removeFeatureState({ source: 'countries', id: iso }, 'popBand')
        } catch { /* ignore */ }
      }
      painted.current = []
    }
    if (!enabled || !population) {
      clear()
      return
    }
    clear()
    const next: string[] = []
    for (const row of population) {
      try {
        map.setFeatureState({ source: 'countries', id: row.iso2 }, { popBand: popBand(row.value) })
        next.push(row.iso2)
      } catch { /* ignore */ }
    }
    painted.current = next
    return clear
  }, [map, ready, enabled, population])
}
