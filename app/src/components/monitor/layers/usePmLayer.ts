import { useEffect } from 'react'
import type { GeoJSONSource, MapLayerMouseEvent } from 'maplibre-gl'
import type { PmEvent } from '../shared'
import { flyTo, useMonitorMap } from '../mapContext'
import {
  addClusterBubbleLayers,
  bindClusterExpand,
  ensureClusteredSource,
  offsetAround,
  setLayersVisible,
  UNCLUSTERED,
} from './clustered'

const LEGACY = ['pm-fill', 'pm-arc'] as const
const PM_LAYERS = ['pm-clusters', 'pm-cluster-count', 'pm-ring', 'pm-core'] as const
const ALL_IDS = [...LEGACY, ...PM_LAYERS] as const

function ensure(map: NonNullable<ReturnType<typeof useMonitorMap>['map']>) {
  for (const id of LEGACY) {
    if (map.getLayer(id)) map.removeLayer(id)
  }
  ensureClusteredSource(map, 'pm', 'pm-clusters', ALL_IDS, { radius: 58, maxZoom: 5 })
  addClusterBubbleLayers(map, {
    source: 'pm',
    clusterId: 'pm-clusters',
    countId: 'pm-cluster-count',
    color: '#7C3AED',
    stroke: '#C4B5FD',
  })
  if (!map.getLayer('pm-ring')) {
    map.addLayer({
      id: 'pm-ring',
      type: 'circle',
      source: 'pm',
      filter: UNCLUSTERED,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['get', 'p'], 0, 8, 100, 16],
        'circle-color': 'transparent',
        'circle-opacity': 0.12,
        'circle-stroke-width': 2,
        'circle-stroke-color': '#A78BFA',
        'circle-stroke-opacity': 0.85,
        'circle-pitch-alignment': 'map',
      },
    })
  }
  if (!map.getLayer('pm-core')) {
    map.addLayer({
      id: 'pm-core',
      type: 'circle',
      source: 'pm',
      filter: UNCLUSTERED,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['get', 'p'], 0, 3.2, 100, 6.5],
        'circle-color': '#7C3AED',
        'circle-opacity': 0.95,
        'circle-pitch-alignment': 'map',
      },
    })
  }
}

export function usePmLayer(
  enabled: boolean,
  events: PmEvent[] | undefined,
  fly: boolean,
  onSelect: (id: string) => void,
) {
  const { map, ready } = useMonitorMap()

  useEffect(() => {
    if (!map || !ready) return
    if (!enabled) {
      setLayersVisible(map, PM_LAYERS, false)
      return
    }
    ensure(map)
    setLayersVisible(map, PM_LAYERS, true)
    const counts = new Map<string, number>()
    const features = (events ?? []).map((ev) => {
      const key = ev.countries[0]?.iso2 ?? `${ev.lon.toFixed(1)},${ev.lat.toFixed(1)}`
      const i = counts.get(key) ?? 0
      counts.set(key, i + 1)
      const [lon, lat] = offsetAround(i, ev.lon, ev.lat)
      return {
        type: 'Feature' as const,
        properties: { id: ev.id, p: Math.min(100, Math.max(0, ev.probability)) },
        geometry: { type: 'Point' as const, coordinates: [lon, lat] },
      }
    })
    const src = map.getSource('pm') as GeoJSONSource | undefined
    src?.setData({ type: 'FeatureCollection', features })
  }, [map, ready, enabled, events])

  useEffect(() => {
    if (!map || !ready) return
    ensure(map)
    const onClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      if (!id) return
      onSelect(id)
      const ev = (events ?? []).find((x) => x.id === id)
      if (fly && ev) flyTo(map, ev.lon, ev.lat)
    }
    map.on('click', 'pm-core', onClick)
    map.on('click', 'pm-ring', onClick)
    const unbind = bindClusterExpand(map, ['pm-clusters', 'pm-cluster-count'], 'pm')
    return () => {
      map.off('click', 'pm-core', onClick)
      map.off('click', 'pm-ring', onClick)
      unbind()
    }
  }, [map, ready, fly, onSelect, events])
}
