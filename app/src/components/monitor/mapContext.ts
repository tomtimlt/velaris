import { createContext, useContext } from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'

export type MapCtx = { map: MapLibreMap | null; ready: boolean }

export const MapContext = createContext<MapCtx>({ map: null, ready: false })

export function useMonitorMap() {
  return useContext(MapContext)
}

export function flyTo(map: MapLibreMap, lon: number, lat: number) {
  map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), 4), duration: 700 })
}
