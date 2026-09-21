import type {
  ExpressionSpecification,
  FilterSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
} from "maplibre-gl";

export const UNCLUSTERED: FilterSpecification = ["!", ["has", "point_count"]];

const DEG = Math.PI / 180;

/** Tight sunflower so same-country events cluster at world zoom and split by z5. */
export function offsetAround(
  index: number,
  lon: number,
  lat: number,
  spacing = 0.28
): [number, number] {
  if (index <= 0) return [lon, lat];
  const ang = index * 2.399963229728653;
  const r = spacing * (1 + Math.floor((index - 1) / 8) * 0.85);
  const dLon = (Math.cos(ang) * r) / Math.max(0.35, Math.cos(lat * DEG));
  return [lon + dLon, lat + Math.sin(ang) * r];
}

export function setLayersVisible(
  map: MapLibreMap,
  ids: readonly string[],
  visible: boolean
) {
  const v = visible ? "visible" : "none";
  for (const id of ids) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", v);
  }
}

export function wipeLayersAndSource(
  map: MapLibreMap,
  sourceId: string,
  layerIds: readonly string[]
) {
  for (const id of layerIds) {
    if (map.getLayer(id)) map.removeLayer(id);
  }
  if (map.getSource(sourceId)) map.removeSource(sourceId);
}

export function ensureClusteredSource(
  map: MapLibreMap,
  sourceId: string,
  _clusterLayerId: string,
  allLayerIds: readonly string[],
  opts?: {
    radius?: number;
    maxZoom?: number;
    clusterProperties?: Record<string, ExpressionSpecification>;
    /** Property to use as the feature id — required for feature-state hover. */
    promoteId?: string;
  }
) {
  if (map.getSource(sourceId)) return;
  for (const id of allLayerIds) {
    if (map.getLayer(id)) map.removeLayer(id);
  }
  map.addSource(sourceId, {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
    cluster: true,
    clusterRadius: opts?.radius ?? 52,
    clusterMaxZoom: opts?.maxZoom ?? 5,
    clusterMinPoints: 2,
    ...(opts?.clusterProperties
      ? { clusterProperties: opts.clusterProperties }
      : {}),
    ...(opts?.promoteId ? { promoteId: opts.promoteId } : {}),
  });
}

export function addClusterBubbleLayers(
  map: MapLibreMap,
  opts: {
    source: string;
    clusterId: string;
    countId: string;
    color: string | ExpressionSpecification;
    stroke?: string;
    text?: string;
    beforeId?: string;
  }
) {
  if (!map.getLayer(opts.clusterId)) {
    map.addLayer(
      {
        id: opts.clusterId,
        type: "circle",
        source: opts.source,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": opts.color as never,
          "circle-radius": [
            "step",
            ["get", "point_count"],
            16,
            6,
            20,
            15,
            26,
            40,
            32,
          ],
          "circle-opacity": 0.9,
          "circle-stroke-width": 2,
          "circle-stroke-color": opts.stroke ?? "#F4F0FF",
          "circle-pitch-alignment": "map",
        },
      },
      opts.beforeId
    );
  }
  if (!map.getLayer(opts.countId)) {
    map.addLayer(
      {
        id: opts.countId,
        type: "symbol",
        source: opts.source,
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Open Sans Regular", "Arial Unicode MS Regular"],
          "text-size": 11,
          "text-allow-overlap": true,
          "text-ignore-placement": true,
        },
        paint: {
          "text-color": opts.text ?? "#F4F0FF",
          "text-halo-color": "#000000",
          "text-halo-width": 1,
        },
      },
      opts.beforeId
    );
  }
}

export function bindClusterExpand(
  map: MapLibreMap,
  layerIds: readonly string[],
  sourceId: string
) {
  const onClick = (e: MapLayerMouseEvent) => {
    const f = e.features?.[0];
    const clusterId = f?.properties?.cluster_id as number | undefined;
    if (clusterId == null || !f || f.geometry.type !== "Point") return;
    const src = map.getSource(sourceId) as GeoJSONSource | undefined;
    if (!src) return;
    const coords = f.geometry.coordinates as [number, number];
    void src.getClusterExpansionZoom(clusterId).then(zoom => {
      const next = Number.isFinite(zoom) ? zoom : map.getZoom() + 1.4;
      map.easeTo({
        center: coords,
        zoom: Math.min(Math.max(next, map.getZoom() + 1.15), 6.8),
        duration: 420,
      });
    });
  };
  for (const id of layerIds) map.on("click", id, onClick);
  return () => {
    for (const id of layerIds) map.off("click", id, onClick);
  };
}
