import { useEffect } from "react";
import type {
  FilterSpecification,
  GeoJSONSource,
  MapLayerMouseEvent,
} from "maplibre-gl";
import { QUAKE_COLOR, type Quake } from "../shared";
import { useMonitorMap } from "../mapContext";
import { QUAKE_CLUSTER_COLOR } from "./layerStyles";
import {
  addClusterBubbleLayers,
  bindClusterExpand,
  ensureClusteredSource,
  setLayersVisible,
  UNCLUSTERED,
} from "./clustered";

const QUAKE_LAYERS = [
  "quakes-clusters",
  "quakes-cluster-count",
  "quakes-ring",
  "quakes-core",
  "quakes-label",
] as const;

function ensure(map: NonNullable<ReturnType<typeof useMonitorMap>["map"]>) {
  ensureClusteredSource(map, "quakes", "quakes-clusters", QUAKE_LAYERS, {
    radius: 48,
    maxZoom: 5,
    clusterProperties: { maxMag: ["max", ["get", "mag"]] },
  });
  addClusterBubbleLayers(map, {
    source: "quakes",
    clusterId: "quakes-clusters",
    countId: "quakes-cluster-count",
    color: QUAKE_CLUSTER_COLOR,
    stroke: "#1A1208",
  });
  if (!map.getLayer("quakes-ring")) {
    map.addLayer({
      id: "quakes-ring",
      type: "circle",
      source: "quakes",
      filter: UNCLUSTERED,
      paint: {
        "circle-radius": [
          "interpolate",
          ["exponential", 2],
          ["zoom"],
          1,
          ["*", ["get", "mag"], 2.2],
          5,
          ["*", ["get", "mag"], 9],
        ],
        "circle-color": ["get", "color"],
        "circle-opacity": ["*", ["get", "opacity"], 0.18],
        "circle-stroke-width": 1,
        "circle-stroke-color": ["get", "color"],
        "circle-stroke-opacity": ["*", ["get", "opacity"], 0.55],
        "circle-pitch-alignment": "map",
      },
    });
  }
  if (!map.getLayer("quakes-core")) {
    map.addLayer({
      id: "quakes-core",
      type: "circle",
      source: "quakes",
      filter: UNCLUSTERED,
      paint: {
        "circle-radius": [
          "interpolate",
          ["exponential", 2],
          ["zoom"],
          1,
          ["+", 2, ["*", ["get", "mag"], 0.5]],
          5,
          ["+", 4, ["*", ["get", "mag"], 1.4]],
        ],
        "circle-color": ["get", "color"],
        "circle-opacity": ["get", "opacity"],
        "circle-pitch-alignment": "map",
      },
    });
  }
  if (!map.getLayer("quakes-label")) {
    map.addLayer({
      id: "quakes-label",
      type: "symbol",
      source: "quakes",
      minzoom: 2.4,
      // Composed filters widen to plain arrays without this; the tuple shape
      // is what maplibre's own type wants.
      filter: [
        "all",
        UNCLUSTERED,
        [">=", ["get", "mag"], 5],
      ] as FilterSpecification,
      layout: {
        "text-field": [
          "number-format",
          ["get", "mag"],
          { "min-fraction-digits": 1, "max-fraction-digits": 1 },
        ],
        "text-font": ["Open Sans Regular", "Arial Unicode MS Regular"],
        "text-size": 10,
        "text-allow-overlap": true,
      },
      paint: { "text-color": "#FFFFFF" },
    });
  }
}

export function useQuakeLayer(
  enabled: boolean,
  quakes: Quake[] | undefined,
  onSelect: (id: string) => void
) {
  const { map, ready } = useMonitorMap();

  useEffect(() => {
    if (!map || !ready) return;
    if (!enabled) {
      setLayersVisible(map, QUAKE_LAYERS, false);
      return;
    }
    ensure(map);
    setLayersVisible(map, QUAKE_LAYERS, true);
    const src = map.getSource("quakes") as GeoJSONSource | undefined;
    src?.setData({
      type: "FeatureCollection",
      features: (quakes ?? []).map(q => {
        const depthFade =
          q.depthClass === "SHALLOW"
            ? 1
            : q.depthClass === "INTERMEDIATE"
              ? 0.75
              : q.depthClass === "DEEP"
                ? 0.55
                : 0.4;
        return {
          type: "Feature" as const,
          properties: {
            id: q.id,
            mag: q.mag,
            color: QUAKE_COLOR[q.band] ?? "#6A7380",
            opacity: depthFade,
          },
          geometry: { type: "Point" as const, coordinates: [q.lon, q.lat] },
        };
      }),
    });
  }, [map, ready, enabled, quakes]);

  useEffect(() => {
    if (!map || !ready) return;
    ensure(map);
    const onClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (!id) return;
      onSelect(id);
    };
    map.on("click", "quakes-core", onClick);
    map.on("click", "quakes-ring", onClick);
    const unbind = bindClusterExpand(
      map,
      ["quakes-clusters", "quakes-cluster-count"],
      "quakes"
    );
    return () => {
      map.off("click", "quakes-core", onClick);
      map.off("click", "quakes-ring", onClick);
      unbind();
    };
  }, [map, ready, onSelect]);
}
