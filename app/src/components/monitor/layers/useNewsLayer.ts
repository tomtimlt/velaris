import { useEffect, useRef } from 'react'
import type { GeoJSONSource, MapLayerMouseEvent } from 'maplibre-gl'
import { IMPORTANCE_COLOR, IMPORTANCE_RANK, type NewsArc, type NewsPoint } from '../shared'
import { greatCircle, pointAt, slicePath, splitAntimeridian, unwrapLongitudes, wrapLon } from '../geo'
import { flyTo, useMonitorMap } from '../mapContext'
import { NEWS_CLUSTER_COLOR } from './layerStyles'
import {
  addClusterBubbleLayers,
  bindClusterExpand,
  ensureClusteredSource,
  UNCLUSTERED,
} from './clustered'

const NEWS_LAYERS = [
  'news-clusters',
  'news-cluster-count',
  'news-points',
  'news-points-core',
  'news-arcs',
  'news-arc-fly',
  'news-heads',
] as const
const NEWS_PT_LAYERS = ['news-clusters', 'news-cluster-count', 'news-points', 'news-points-core'] as const
const COMET_SPAN = 0.1

type Flight = {
  id: string
  color: string
  count: number
  path: [number, number][]
  parts: [number, number][][]
  t: number
  speed: number
}

function hashId(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return Math.abs(h)
}

function arcColor(avgRank: number): string {
  if (avgRank >= 2.5) return '#FF3333'
  if (avgRank >= 1.5) return '#FF8A1F'
  return '#3DBE6A'
}

function ensure(map: NonNullable<ReturnType<typeof useMonitorMap>['map']>) {
  if (!map.getSource('news-arc')) {
    map.addSource('news-arc', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addLayer({
      id: 'news-arcs',
      type: 'line',
      source: 'news-arc',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['interpolate', ['linear'], ['get', 'count'], 1, 0.5, 8, 1.6],
        'line-opacity': 0.22,
        'line-blur': 0.35,
      },
    })
  }
  const beforeFly = map.getLayer('news-arc-fly') ? 'news-arc-fly' : undefined
  ensureClusteredSource(map, 'news-pts', 'news-clusters', NEWS_PT_LAYERS, {
    radius: 50,
    maxZoom: 5,
    clusterProperties: { maxRank: ['max', ['get', 'rank']] },
  })
  addClusterBubbleLayers(map, {
    source: 'news-pts',
    clusterId: 'news-clusters',
    countId: 'news-cluster-count',
    color: NEWS_CLUSTER_COLOR,
    stroke: '#081018',
    beforeId: beforeFly,
  })
  if (!map.getLayer('news-points')) {
    map.addLayer(
      {
        id: 'news-points',
        type: 'circle',
        source: 'news-pts',
        filter: UNCLUSTERED,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 1, 5, 12, 14],
          'circle-color': 'transparent',
          'circle-stroke-width': 2,
          'circle-stroke-color': ['get', 'color'],
          'circle-opacity': 0.15,
          'circle-pitch-alignment': 'map',
        },
      },
      beforeFly,
    )
  }
  if (!map.getLayer('news-points-core')) {
    map.addLayer(
      {
        id: 'news-points-core',
        type: 'circle',
        source: 'news-pts',
        filter: UNCLUSTERED,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'count'], 1, 2.2, 12, 4.5],
          'circle-color': ['get', 'color'],
          'circle-pitch-alignment': 'map',
        },
      },
      beforeFly,
    )
  }
  if (!map.getSource('news-fly')) {
    map.addSource('news-fly', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addSource('news-heads', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addLayer({
      id: 'news-arc-fly',
      type: 'line',
      source: 'news-fly',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['interpolate', ['linear'], ['get', 'count'], 1, 2.2, 8, 4],
        'line-opacity': 0.95,
        'line-blur': 0.15,
      },
    })
    map.addLayer({
      id: 'news-heads',
      type: 'circle',
      source: 'news-heads',
      paint: {
        'circle-radius': 5,
        'circle-color': ['get', 'color'],
        'circle-stroke-width': 1.2,
        'circle-stroke-color': '#F4F0FF',
        'circle-stroke-opacity': 0.55,
        'circle-pitch-alignment': 'map',
      },
    })
  }
}

function mergeFlights(prev: Flight[], next: Flight[]): Flight[] {
  const byId = new Map(prev.map((f) => [f.id, f]))
  return next.map((f) => {
    const old = byId.get(f.id)
    return old ? { ...f, t: old.t } : f
  })
}

function buildFlights(arcs: NewsArc[] | undefined): Flight[] {
  return (arcs ?? []).map((a) => {
    const id = `${a.from}->${a.to}`
    const raw = greatCircle(a.lon1, a.lat1, a.lon2, a.lat2)
    const path = unwrapLongitudes(raw)
    const h = hashId(id)
    return {
      id,
      color: arcColor(a.avgRank),
      count: a.count,
      path,
      parts: splitAntimeridian(path),
      t: (h % 100) / 100,
      speed: 0.018 + (h % 6) * 0.004,
    }
  })
}

type LineFeat = {
  type: 'Feature'
  properties: { id: string; count: number; color: string }
  geometry: { type: 'LineString'; coordinates: [number, number][] }
}

type PointFeat = {
  type: 'Feature'
  properties: { id?: string; iso2?: string; count?: number; color: string }
  geometry: { type: 'Point'; coordinates: [number, number] }
}

function empty() {
  return { type: 'FeatureCollection' as const, features: [] }
}

export function useNewsLayer(
  enabled: boolean,
  points: NewsPoint[] | undefined,
  arcs: NewsArc[] | undefined,
  fly: boolean,
  onArc: (id: string) => void,
  onPoint: (iso2: string) => void,
) {
  const { map, ready } = useMonitorMap()
  const flightsRef = useRef<Flight[]>([])

  useEffect(() => {
    if (!map || !ready) return
    if (!enabled) {
      for (const id of NEWS_LAYERS) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none')
      }
      const flySrc = map.getSource('news-fly') as GeoJSONSource | undefined
      flySrc?.setData(empty())
      const headSrc = map.getSource('news-heads') as GeoJSONSource | undefined
      headSrc?.setData(empty())
      flightsRef.current = []
      return
    }
    ensure(map)
    for (const id of NEWS_LAYERS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible')
    }
    const pts = map.getSource('news-pts') as GeoJSONSource | undefined
    pts?.setData({
      type: 'FeatureCollection',
      features: (points ?? []).map((p) => ({
        type: 'Feature' as const,
        properties: {
          iso2: p.iso2,
          count: p.count,
          rank: IMPORTANCE_RANK[p.importance],
          color: IMPORTANCE_COLOR[p.importance],
        },
        geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] },
      })),
    })
    const flights = mergeFlights(flightsRef.current, buildFlights(arcs))
    flightsRef.current = flights
    const trail: LineFeat[] = []
    for (const f of flights) {
      for (const coords of f.parts) {
        trail.push({
          type: 'Feature',
          properties: { id: f.id, count: f.count, color: f.color },
          geometry: { type: 'LineString', coordinates: coords },
        })
      }
    }
    const arcSrc = map.getSource('news-arc') as GeoJSONSource | undefined
    arcSrc?.setData({ type: 'FeatureCollection', features: trail })
    if (flights.length === 0) {
      const flySrc = map.getSource('news-fly') as GeoJSONSource | undefined
      flySrc?.setData(empty())
      const headSrc = map.getSource('news-heads') as GeoJSONSource | undefined
      headSrc?.setData(empty())
    }
  }, [map, ready, enabled, points, arcs])

  useEffect(() => {
    if (!map || !ready || !enabled) return
    const reduce =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const flights = flightsRef.current
      if (flights.length === 0) {
        raf = requestAnimationFrame(tick)
        return
      }
      const flyFeats: LineFeat[] = []
      const heads: PointFeat[] = []
      for (const f of flights) {
        f.t = (f.t + dt * f.speed) % 1
        const headT = f.t
        const tailT = headT - COMET_SPAN
        const sliced = tailT >= 0 ? slicePath(f.path, tailT, headT) : slicePath(f.path, 0, headT)
        for (const coords of splitAntimeridian(sliced)) {
          flyFeats.push({
            type: 'Feature',
            properties: { id: f.id, count: f.count, color: f.color },
            geometry: { type: 'LineString', coordinates: coords },
          })
        }
        const tip = pointAt(f.path, headT)
        heads.push({
          type: 'Feature',
          properties: { id: f.id, color: f.color },
          geometry: { type: 'Point', coordinates: [wrapLon(tip[0]), tip[1]] },
        })
      }
      const flySrc = map.getSource('news-fly') as GeoJSONSource | undefined
      flySrc?.setData({ type: 'FeatureCollection', features: flyFeats })
      const headSrc = map.getSource('news-heads') as GeoJSONSource | undefined
      headSrc?.setData({ type: 'FeatureCollection', features: heads })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
    }
  }, [map, ready, enabled])

  useEffect(() => {
    if (!map || !ready) return
    ensure(map)
    const onClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      if (!id) return
      onArc(id)
      const geom = e.features?.[0]?.geometry
      if (fly && geom && geom.type === 'LineString') {
        const mid = geom.coordinates[Math.floor(geom.coordinates.length / 2)]
        flyTo(map, mid[0], mid[1])
      }
    }
    map.on('click', 'news-arcs', onClick)
    map.on('click', 'news-arc-fly', onClick)
    map.on('click', 'news-heads', onClick)
    const onPointClick = (e: MapLayerMouseEvent) => {
      const iso2 = e.features?.[0]?.properties?.iso2 as string | undefined
      if (!iso2) return
      onPoint(iso2)
      const geom = e.features?.[0]?.geometry
      if (fly && geom && geom.type === 'Point') flyTo(map, geom.coordinates[0], geom.coordinates[1])
    }
    map.on('click', 'news-points', onPointClick)
    map.on('click', 'news-points-core', onPointClick)
    const unbind = bindClusterExpand(map, ['news-clusters', 'news-cluster-count'], 'news-pts')
    return () => {
      map.off('click', 'news-arcs', onClick)
      map.off('click', 'news-arc-fly', onClick)
      map.off('click', 'news-heads', onClick)
      map.off('click', 'news-points', onPointClick)
      map.off('click', 'news-points-core', onPointClick)
      unbind()
    }
  }, [map, ready, fly, onArc, onPoint])
}
