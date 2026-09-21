import { useEffect } from 'react'
import type { GeoJSONSource } from 'maplibre-gl'
import { BRAND_GREEN } from '@/lib/brandColors'
import type { PmEvent } from '../shared'
import { useMonitorMap } from '../mapContext'
import { zoneIdForQuestion, zoneRing } from '../zoneShapes'
import { wipeLayersAndSource } from './clustered'

const LEGACY = ['pm-fill', 'pm-arc', 'pm-clusters', 'pm-cluster-count', 'pm-ring', 'pm-core'] as const
const PM_LAYERS = ['pm-country-fill', 'pm-country-line', 'pm-water-fill', 'pm-water-line'] as const

const PM_COLOR = BRAND_GREEN

/**
 * Markets are drawn as the ground they are about: a country gets its own
 * borders (straight off the countries source, so they are the real ones), a
 * strait gets its traced channel. Nothing here is clickable — the country
 * click in MapCanvas already owns that gesture, and a market polygon sitting
 * on top of a country would eat it.
 */
function ensure(map: NonNullable<ReturnType<typeof useMonitorMap>['map']>) {
  for (const id of LEGACY) {
    if (map.getLayer(id)) map.removeLayer(id)
  }
  if (map.getSource('pm')) wipeLayersAndSource(map, 'pm', [])

  if (!map.getLayer('pm-country-fill')) {
    map.addLayer({
      id: 'pm-country-fill',
      type: 'fill',
      source: 'countries',
      filter: ['in', ['get', 'iso2'], ['literal', []]],
      paint: { 'fill-color': PM_COLOR, 'fill-opacity': 0.22 },
    })
  }
  if (!map.getLayer('pm-country-line')) {
    map.addLayer({
      id: 'pm-country-line',
      type: 'line',
      source: 'countries',
      filter: ['in', ['get', 'iso2'], ['literal', []]],
      paint: { 'line-color': PM_COLOR, 'line-width': 1.6, 'line-opacity': 0.8 },
    })
  }
  if (!map.getSource('pm-water')) {
    map.addSource('pm-water', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addLayer({
      id: 'pm-water-fill',
      type: 'fill',
      source: 'pm-water',
      paint: { 'fill-color': PM_COLOR, 'fill-opacity': 0.24 },
    })
    map.addLayer({
      id: 'pm-water-line',
      type: 'line',
      source: 'pm-water',
      paint: { 'line-color': PM_COLOR, 'line-width': 1.6, 'line-opacity': 0.85 },
    })
  }
}

function setVisible(map: NonNullable<ReturnType<typeof useMonitorMap>['map']>, visible: boolean) {
  for (const id of PM_LAYERS) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
  }
}

export function usePmLayer(enabled: boolean, events: PmEvent[] | undefined) {
  const { map, ready } = useMonitorMap()

  useEffect(() => {
    if (!map || !ready) return
    if (!enabled) {
      setVisible(map, false)
      return
    }
    ensure(map)
    setVisible(map, true)

    const isos = new Set<string>()
    const zoneIds = new Set<string>()
    for (const ev of events ?? []) {
      const zoneId = zoneIdForQuestion(ev.question)
      if (zoneId) zoneIds.add(zoneId)
      for (const c of ev.countries) isos.add(c.iso2)
    }

    const isoFilter = ['in', ['get', 'iso2'], ['literal', [...isos]]] as never
    map.setFilter('pm-country-fill', isoFilter)
    map.setFilter('pm-country-line', isoFilter)

    const water = [...zoneIds]
      .map((id) => ({ id, ring: zoneRing(id) }))
      .filter((z): z is { id: string; ring: [number, number][] } => z.ring != null)
      .map((z) => ({
        type: 'Feature' as const,
        properties: { id: z.id },
        geometry: { type: 'Polygon' as const, coordinates: [z.ring] },
      }))
    const src = map.getSource('pm-water') as GeoJSONSource | undefined
    src?.setData({ type: 'FeatureCollection', features: water })
  }, [map, ready, enabled, events])
}
