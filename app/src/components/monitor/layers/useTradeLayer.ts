import { useEffect } from 'react'
import type { GeoJSONSource, MapLayerMouseEvent } from 'maplibre-gl'
import { TRADE_EXPORT, TRADE_IMPORT, type TradeCorridor, type TradePartner } from '../shared'
import { greatCircle, splitAntimeridian, tradeOffset, unwrapLongitudes } from '../geo'
import { flyTo, useMonitorMap } from '../mapContext'

const LAYERS = ['trade-arc', 'trade-arc-hover', 'trade-arc-hit', 'trade-arc-hover-hit'] as const

export type TradeFocus = {
  iso2: string
  lon: number
  lat: number
  partners: TradePartner[]
}

function mag(value: number, min: number, max: number): number {
  const lo = Math.log(Math.max(min, 1))
  const hi = Math.log(Math.max(max, min + 1))
  const v = Math.log(Math.max(value, 1))
  return hi <= lo ? 1 : (v - lo) / (hi - lo)
}

function lineFeatures(
  id: string,
  fromLon: number,
  fromLat: number,
  toLon: number,
  toLat: number,
  color: string,
  value: number,
  emphasis: 'persist' | 'hover',
  min: number,
  max: number,
  offset: number,
) {
  const parts = splitAntimeridian(unwrapLongitudes(greatCircle(fromLon, fromLat, toLon, toLat)))
  return parts.map((coords, i) => ({
    type: 'Feature' as const,
    properties: { id, color, mag: mag(value, min, max), emphasis, seq: i, offset },
    geometry: { type: 'LineString' as const, coordinates: coords },
  }))
}

const LINE_PAINT = {
  persist: {
    'line-color': ['get', 'color'],
    'line-width': ['interpolate', ['linear'], ['get', 'mag'], 0, 1.2, 1, 3.2],
    'line-opacity': 0.42,
    'line-offset': ['to-number', ['coalesce', ['get', 'offset'], 0]],
  },
  hover: {
    'line-color': ['get', 'color'],
    'line-width': ['interpolate', ['linear'], ['get', 'mag'], 0, 2.2, 1, 5],
    'line-opacity': 0.92,
    'line-offset': ['to-number', ['coalesce', ['get', 'offset'], 0]],
  },
  hit: {
    'line-color': '#ffffff',
    'line-width': 16,
    'line-opacity': 0.015,
    'line-offset': ['to-number', ['coalesce', ['get', 'offset'], 0]],
  },
} as const

function ensure(map: NonNullable<ReturnType<typeof useMonitorMap>['map']>) {
  if (!map.getSource('trade')) {
    map.addSource('trade', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addSource('trade-hover', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addLayer({
      id: 'trade-arc',
      type: 'line',
      source: 'trade',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: LINE_PAINT.persist as never,
    })
    map.addLayer({
      id: 'trade-arc-hover',
      type: 'line',
      source: 'trade-hover',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: LINE_PAINT.hover as never,
    })
  } else {
    for (const [key, value] of Object.entries(LINE_PAINT.persist)) {
      try { map.setPaintProperty('trade-arc', key as never, value as never) } catch { /* layer missing */ }
    }
    for (const [key, value] of Object.entries(LINE_PAINT.hover)) {
      try { map.setPaintProperty('trade-arc-hover', key as never, value as never) } catch { /* layer missing */ }
    }
  }
  if (!map.getLayer('trade-arc-hit')) {
    map.addLayer({
      id: 'trade-arc-hit',
      type: 'line',
      source: 'trade',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: LINE_PAINT.hit as never,
    })
  }
  if (!map.getLayer('trade-arc-hover-hit')) {
    map.addLayer({
      id: 'trade-arc-hover-hit',
      type: 'line',
      source: 'trade-hover',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: LINE_PAINT.hit as never,
    })
  }
}

function partnerArcs(focuses: TradeFocus[]) {
  const feats: ReturnType<typeof lineFeatures>[number][] = []
  const seen = new Set<string>()
  const vals = focuses.flatMap((f) =>
    f.partners.flatMap((p) => [p.exportValue, p.importValue]).filter((n): n is number => n != null && n > 0),
  )
  const hMin = vals.length ? Math.min(...vals) : 1
  const hMax = vals.length ? Math.max(...vals) : 1
  for (const focus of focuses) {
    for (const p of focus.partners) {
      // Fixed lane (not scaled by partner index): these arcs all radiate from
      // the same focus point, so a growing offset fans them out away from the
      // country instead of just separating export from import of one partner.
      const slot = 0
      if (p.exportValue != null && p.exportValue > 0) {
        const id = `${focus.iso2}->${p.iso2}`
        if (!seen.has(id)) {
          seen.add(id)
          feats.push(
            ...lineFeatures(
              id,
              focus.lon,
              focus.lat,
              p.lon,
              p.lat,
              TRADE_EXPORT,
              p.exportValue,
              'hover',
              hMin,
              hMax,
              tradeOffset('export', slot),
            ),
          )
        }
      }
      if (p.importValue != null && p.importValue > 0) {
        const id = `${p.iso2}->${focus.iso2}`
        if (!seen.has(id)) {
          seen.add(id)
          feats.push(
            ...lineFeatures(
              id,
              p.lon,
              p.lat,
              focus.lon,
              focus.lat,
              TRADE_IMPORT,
              p.importValue,
              'hover',
              hMin,
              hMax,
              tradeOffset('import', slot),
            ),
          )
        }
      }
    }
  }
  return feats
}

export function useTradeLayer(
  enabled: boolean,
  corridors: TradeCorridor[] | undefined,
  focuses: TradeFocus[],
  fly: boolean,
  onSelect: (id: string) => void,
) {
  const { map, ready } = useMonitorMap()

  useEffect(() => {
    if (!map || !ready) return
    if (!enabled) {
      for (const id of LAYERS) {
        if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none')
      }
      return
    }
    ensure(map)
    for (const id of LAYERS) map.setLayoutProperty(id, 'visibility', 'visible')

    const persistSrc = map.getSource('trade') as GeoJSONSource | undefined
    const hoverSrc = map.getSource('trade-hover') as GeoJSONSource | undefined

    if (focuses.length > 0) {
      persistSrc?.setData({ type: 'FeatureCollection', features: [] })
      hoverSrc?.setData({ type: 'FeatureCollection', features: partnerArcs(focuses) })
      return
    }

    const persist = corridors ?? []
    const persistVals = persist.map((c) => c.value)
    const pMin = persistVals.length ? Math.min(...persistVals) : 1
    const pMax = persistVals.length ? Math.max(...persistVals) : 1
    // Fixed lane, not scaled by array position: corridors that share a hub
    // country would otherwise fan out around it instead of converging.
    const persistFeats = persist.flatMap((c) =>
      lineFeatures(c.id, c.lon1, c.lat1, c.lon2, c.lat2, TRADE_EXPORT, c.value, 'persist', pMin, pMax, tradeOffset('export', 0)),
    )
    persistSrc?.setData({ type: 'FeatureCollection', features: persistFeats })
    hoverSrc?.setData({ type: 'FeatureCollection', features: [] })
  }, [map, ready, enabled, corridors, focuses])

  useEffect(() => {
    if (!map || !ready) return
    ensure(map)
    const onClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      if (!id) return
      onSelect(id)
      const geom = e.features?.[0]?.geometry
      if (fly && geom && geom.type === 'LineString') {
        const mid = geom.coordinates[Math.floor(geom.coordinates.length / 2)]
        flyTo(map, mid[0], mid[1])
      }
    }
    for (const id of LAYERS) map.on('click', id, onClick)
    return () => {
      for (const id of LAYERS) map.off('click', id, onClick)
    }
  }, [map, ready, fly, onSelect])
}
