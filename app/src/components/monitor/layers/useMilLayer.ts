import { useEffect } from 'react'
import type { GeoJSONSource, MapLayerMouseEvent } from 'maplibre-gl'
import { MIL_COLOR, type MilFlight } from '../shared'
import { flyTo, useMonitorMap } from '../mapContext'
import { MIL_CLUSTER_COLOR } from './layerStyles'
import {
  addClusterBubbleLayers,
  bindClusterExpand,
  ensureClusteredSource,
  setLayersVisible,
  UNCLUSTERED,
} from './clustered'

const MIL_LAYERS = ['mil-clusters', 'mil-cluster-count', 'mil-icon'] as const

function planeIcon(): ImageData {
  const s = 24
  const c = document.createElement('canvas')
  c.width = s
  c.height = s
  const ctx = c.getContext('2d')!
  ctx.translate(12, 12)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(0, -10)
  ctx.lineTo(7, 9)
  ctx.lineTo(0, 5)
  ctx.lineTo(-7, 9)
  ctx.closePath()
  ctx.fill()
  return ctx.getImageData(0, 0, s, s)
}

function ensure(map: NonNullable<ReturnType<typeof useMonitorMap>['map']>) {
  if (!map.hasImage('mil-plane')) {
    map.addImage('mil-plane', planeIcon(), { sdf: true })
  }
  ensureClusteredSource(map, 'mil', 'mil-clusters', MIL_LAYERS, {
    radius: 44,
    maxZoom: 5,
    clusterProperties: { hot: ['max', ['get', 'z']] },
  })
  addClusterBubbleLayers(map, {
    source: 'mil',
    clusterId: 'mil-clusters',
    countId: 'mil-cluster-count',
    color: MIL_CLUSTER_COLOR,
    stroke: '#2A1408',
  })
  if (!map.getLayer('mil-icon')) {
    map.addLayer({
      id: 'mil-icon',
      type: 'symbol',
      source: 'mil',
      filter: UNCLUSTERED,
      layout: {
        'icon-image': 'mil-plane',
        'icon-size': 0.7,
        'icon-rotate': ['coalesce', ['get', 'track'], 0],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'symbol-sort-key': ['get', 'z'],
      },
      paint: {
        'icon-color': ['get', 'color'],
        'icon-opacity': ['get', 'opacity'],
      },
    })
  }
}

export function useMilLayer(
  enabled: boolean,
  flights: MilFlight[] | undefined,
  fly: boolean,
  onSelect: (id: string) => void,
) {
  const { map, ready } = useMonitorMap()

  useEffect(() => {
    if (!map || !ready) return
    if (!enabled) {
      setLayersVisible(map, MIL_LAYERS, false)
      return
    }
    ensure(map)
    setLayersVisible(map, MIL_LAYERS, true)
    const src = map.getSource('mil') as GeoJSONSource | undefined
    const now = Date.now()
    src?.setData({
      type: 'FeatureCollection',
      features: (flights ?? []).map((f) => {
        const ageMin = Math.max(0, (now - Date.parse(f.seenAt)) / 60000)
        const opacity = ageMin < 2 ? 1 : ageMin < 10 ? 0.7 : 0.4
        const z = f.klass === 'fighter' || f.klass === 'bomber' || f.klass === 'drone' || f.klass === 'attack' || f.klass === 'awacs' ? 10 : 1
        return {
          type: 'Feature' as const,
          properties: {
            id: f.hex,
            track: f.track ?? 0,
            color: MIL_COLOR[f.klass] ?? '#9A9AA8',
            opacity,
            z,
          },
          geometry: { type: 'Point' as const, coordinates: [f.lon, f.lat] },
        }
      }),
    })
  }, [map, ready, enabled, flights])

  useEffect(() => {
    if (!map || !ready) return
    ensure(map)
    const onClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      if (!id) return
      onSelect(id)
      const geom = e.features?.[0]?.geometry
      if (fly && geom && geom.type === 'Point') flyTo(map, geom.coordinates[0], geom.coordinates[1])
    }
    map.on('click', 'mil-icon', onClick)
    const unbind = bindClusterExpand(map, ['mil-clusters', 'mil-cluster-count'], 'mil')
    return () => {
      map.off('click', 'mil-icon', onClick)
      unbind()
    }
  }, [map, ready, fly, onSelect])
}
