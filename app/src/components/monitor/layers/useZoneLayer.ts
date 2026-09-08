import { useEffect } from 'react'
import type { GeoJSONSource, MapLayerMouseEvent } from 'maplibre-gl'
import { RISK_COLOR, type Zone } from '../shared'
import { circlePolygon } from '../geo'
import { flyTo, useMonitorMap } from '../mapContext'

function ensure(map: NonNullable<ReturnType<typeof useMonitorMap>['map']>) {
  if (map.getSource('zones')) return
  map.addSource('zones', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addLayer({
    id: 'zones-fill',
    type: 'fill',
    source: 'zones',
    filter: ['==', ['get', 'kind'], 'disk'],
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.1 },
  })
  map.addLayer({
    id: 'zones-line',
    type: 'line',
    source: 'zones',
    filter: ['==', ['get', 'kind'], 'disk'],
    paint: { 'line-color': ['get', 'color'], 'line-width': 1.2, 'line-opacity': 0.7 },
  })
  map.addLayer({
    id: 'zones-label',
    type: 'symbol',
    source: 'zones',
    filter: ['==', ['get', 'kind'], 'label'],
    layout: {
      'text-field': ['concat', ['get', 'name'], '\n', ['get', 'risk']],
      'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular'],
      'text-size': 11,
      'text-anchor': 'center',
      'text-allow-overlap': true,
    },
    paint: { 'text-color': '#EDEDF2', 'text-halo-color': '#05070C', 'text-halo-width': 1.4 },
  })
}

export function useZoneLayer(
  enabled: boolean,
  zones: Zone[] | undefined,
  fly: boolean,
  onSelect: (id: string) => void,
) {
  const { map, ready } = useMonitorMap()

  useEffect(() => {
    if (!map || !ready) return
    if (!enabled) {
      for (const id of ['zones-fill', 'zones-line', 'zones-label']) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none')
      }
      return
    }
    ensure(map)
    for (const id of ['zones-fill', 'zones-line', 'zones-label']) {
      map.setLayoutProperty(id, 'visibility', 'visible')
    }
    const features: {
      type: 'Feature'
      properties: Record<string, string>
      geometry: { type: 'Polygon' | 'Point'; coordinates: unknown }
    }[] = []
    for (const z of zones ?? []) {
      const color = RISK_COLOR[z.risk] ?? '#C8A000'
      features.push({
        type: 'Feature',
        properties: { id: z.id, kind: 'disk', color },
        geometry: { type: 'Polygon', coordinates: [circlePolygon(z.lon, z.lat, z.radiusKm)] },
      })
      features.push({
        type: 'Feature',
        properties: { id: z.id, kind: 'label', name: z.name, risk: z.risk },
        geometry: { type: 'Point', coordinates: [z.lon, z.lat] },
      })
    }
    const src = map.getSource('zones') as GeoJSONSource | undefined
    src?.setData({ type: 'FeatureCollection', features: features as never })
  }, [map, ready, enabled, zones])

  useEffect(() => {
    if (!map || !ready) return
    ensure(map)
    const onClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      if (!id) return
      onSelect(id)
      const z = (zones ?? []).find((x) => x.id === id)
      if (fly && z) flyTo(map, z.lon, z.lat)
    }
    map.on('click', 'zones-fill', onClick)
    map.on('click', 'zones-label', onClick)
    return () => {
      map.off('click', 'zones-fill', onClick)
      map.off('click', 'zones-label', onClick)
    }
  }, [map, ready, fly, onSelect, zones])
}
