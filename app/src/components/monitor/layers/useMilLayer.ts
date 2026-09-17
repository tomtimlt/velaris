import { useEffect } from "react";
import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import { MIL_COLOR, type MilFlight } from "../shared";
import { useMonitorMap } from "../mapContext";
import { setLayersVisible, wipeLayersAndSource } from "./clustered";

const MIL_LAYERS = ["mil-icon"] as const;
const LEGACY_MIL = ["mil-clusters", "mil-cluster-count"] as const;

function planeIcon(): ImageData {
  const s = 24;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d")!;
  ctx.translate(12, 12);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, 9);
  ctx.lineTo(0, 5);
  ctx.lineTo(-7, 9);
  ctx.closePath();
  ctx.fill();
  return ctx.getImageData(0, 0, s, s);
}

function ensure(map: NonNullable<ReturnType<typeof useMonitorMap>["map"]>) {
  if (!map.hasImage("mil-plane")) {
    map.addImage("mil-plane", planeIcon(), { sdf: true });
  }
  // Every aircraft is drawn: a cluster bubble hides exactly the thing the
  // layer exists to show — where the individual airframes are. A source left
  // over from the clustered build has to go with them, it still clusters.
  if (map.getLayer(LEGACY_MIL[0])) {
    wipeLayersAndSource(map, "mil", [...LEGACY_MIL, ...MIL_LAYERS]);
  }
  if (!map.getSource("mil")) {
    map.addSource("mil", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
  }
  if (!map.getLayer("mil-icon")) {
    map.addLayer({
      id: "mil-icon",
      type: "symbol",
      source: "mil",
      layout: {
        "icon-image": "mil-plane",
        "icon-size": 0.7,
        "icon-rotate": ["coalesce", ["get", "track"], 0],
        "icon-rotation-alignment": "map",
        "icon-allow-overlap": true,
        "symbol-sort-key": ["get", "z"],
      },
      paint: {
        "icon-color": ["get", "color"],
        "icon-opacity": ["get", "opacity"],
      },
    });
  }
}

export function useMilLayer(
  enabled: boolean,
  flights: MilFlight[] | undefined,
  onSelect: (id: string) => void
) {
  const { map, ready } = useMonitorMap();

  useEffect(() => {
    if (!map || !ready) return;
    if (!enabled) {
      setLayersVisible(map, MIL_LAYERS, false);
      return;
    }
    ensure(map);
    setLayersVisible(map, MIL_LAYERS, true);
    const src = map.getSource("mil") as GeoJSONSource | undefined;
    const now = Date.now();
    src?.setData({
      type: "FeatureCollection",
      features: (flights ?? []).map(f => {
        const ageMin = Math.max(0, (now - Date.parse(f.seenAt)) / 60000);
        const opacity = ageMin < 2 ? 1 : ageMin < 10 ? 0.7 : 0.4;
        const z =
          f.klass === "fighter" ||
          f.klass === "bomber" ||
          f.klass === "drone" ||
          f.klass === "attack" ||
          f.klass === "awacs"
            ? 10
            : 1;
        return {
          type: "Feature" as const,
          properties: {
            id: f.hex,
            track: f.track ?? 0,
            color: MIL_COLOR[f.klass] ?? "#9A9AA8",
            opacity,
            z,
          },
          geometry: { type: "Point" as const, coordinates: [f.lon, f.lat] },
        };
      }),
    });
  }, [map, ready, enabled, flights]);

  useEffect(() => {
    if (!map || !ready) return;
    ensure(map);
    const onClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (!id) return;
      onSelect(id);
    };
    map.on("click", "mil-icon", onClick);
    return () => {
      map.off("click", "mil-icon", onClick);
    };
  }, [map, ready, onSelect]);
}
