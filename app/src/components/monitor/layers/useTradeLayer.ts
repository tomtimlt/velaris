import { useEffect } from "react";
import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import { TRADE_EXPORT, TRADE_IMPORT, type TradePartner } from "../shared";
import {
  bowPath,
  greatCircle,
  splitAntimeridian,
  unwrapLongitudes,
} from "../geo";

// How far export/import bow apart from the direct path, as a fraction of
// the corridor's own chord length — short and long corridors both get a
// proportional, legible curve instead of one fixed pixel amount.
const BOW_FRACTION = 0.16;
import { useMonitorMap } from "../mapContext";

const LAYERS = ["trade-arc", "trade-arc-hit"] as const;

export type TradeFocus = {
  iso2: string;
  lon: number;
  lat: number;
  partners: TradePartner[];
};

function mag(value: number, min: number, max: number): number {
  const lo = Math.log(Math.max(min, 1));
  const hi = Math.log(Math.max(max, min + 1));
  const v = Math.log(Math.max(value, 1));
  return hi <= lo ? 1 : (v - lo) / (hi - lo);
}

function lineFeatures(
  id: string,
  fromLon: number,
  fromLat: number,
  toLon: number,
  toLat: number,
  dir: "export" | "import",
  color: string,
  value: number,
  min: number,
  max: number
) {
  // Bow export and import apart, opposite ways, tapering to 0 at both
  // ends — they still meet at the exact same point, but no longer overlap
  // along the way, and the bulge reads as an arc instead of a near-straight
  // geodesic on short corridors.
  const bowed = bowPath(
    unwrapLongitudes(greatCircle(fromLon, fromLat, toLon, toLat)),
    dir === "export" ? 1 : -1,
    BOW_FRACTION
  );
  const parts = splitAntimeridian(bowed);
  return parts.map(coords => ({
    type: "Feature" as const,
    properties: { id, dir, color, mag: mag(value, min, max) },
    geometry: { type: "LineString" as const, coordinates: coords },
  }));
}

const LINE_PAINT = {
  arc: {
    "line-color": ["get", "color"],
    "line-width": ["interpolate", ["linear"], ["get", "mag"], 0, 3.5, 1, 7.5],
    "line-opacity": 0.92,
  },
  hit: {
    "line-color": "#ffffff",
    "line-width": 18,
    "line-opacity": 0.015,
  },
} as const;

function ensure(map: NonNullable<ReturnType<typeof useMonitorMap>["map"]>) {
  if (!map.getSource("trade")) {
    map.addSource("trade", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    map.addLayer({
      id: "trade-arc",
      type: "line",
      source: "trade",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: LINE_PAINT.arc as never,
    });
    map.addLayer({
      id: "trade-arc-hit",
      type: "line",
      source: "trade",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: LINE_PAINT.hit as never,
    });
  } else {
    for (const [key, value] of Object.entries(LINE_PAINT.arc)) {
      try {
        map.setPaintProperty("trade-arc", key as never, value as never);
      } catch {
        /* layer missing */
      }
    }
  }
}

function partnerArcs(focuses: TradeFocus[]) {
  const feats: ReturnType<typeof lineFeatures>[number][] = [];
  const seen = new Set<string>();
  const vals = focuses.flatMap(f =>
    f.partners
      .flatMap(p => [p.exportValue, p.importValue])
      .filter((n): n is number => n != null && n > 0)
  );
  const hMin = vals.length ? Math.min(...vals) : 1;
  const hMax = vals.length ? Math.max(...vals) : 1;
  for (const focus of focuses) {
    for (const p of focus.partners) {
      // Both directions drawn focus -> partner (never reversed) so every arc
      // from this focus shares its exact start point — lineFeatures bows
      // them apart from there.
      if (p.importValue != null && p.importValue > 0) {
        const id = `${p.iso2}->${focus.iso2}`;
        if (!seen.has(id)) {
          seen.add(id);
          feats.push(
            ...lineFeatures(
              id,
              focus.lon,
              focus.lat,
              p.lon,
              p.lat,
              "import",
              TRADE_IMPORT,
              p.importValue,
              hMin,
              hMax
            )
          );
        }
      }
      if (p.exportValue != null && p.exportValue > 0) {
        const id = `${focus.iso2}->${p.iso2}`;
        if (!seen.has(id)) {
          seen.add(id);
          feats.push(
            ...lineFeatures(
              id,
              focus.lon,
              focus.lat,
              p.lon,
              p.lat,
              "export",
              TRADE_EXPORT,
              p.exportValue,
              hMin,
              hMax
            )
          );
        }
      }
    }
  }
  return feats;
}

export function useTradeLayer(
  enabled: boolean,
  focuses: TradeFocus[],
  onSelect: (id: string) => void
) {
  const { map, ready } = useMonitorMap();

  useEffect(() => {
    if (!map || !ready) return;
    if (!enabled) {
      for (const id of LAYERS) {
        if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
      }
      return;
    }
    ensure(map);
    for (const id of LAYERS) map.setLayoutProperty(id, "visibility", "visible");

    // Nothing shows until a country is hovered or pinned — no arcs drawn
    // just because the layer is on.
    const src = map.getSource("trade") as GeoJSONSource | undefined;
    src?.setData({
      type: "FeatureCollection",
      features: focuses.length > 0 ? partnerArcs(focuses) : [],
    });
  }, [map, ready, enabled, focuses]);

  useEffect(() => {
    if (!map || !ready) return;
    ensure(map);
    const onClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (!id) return;
      onSelect(id);
    };
    for (const id of LAYERS) map.on("click", id, onClick);
    return () => {
      for (const id of LAYERS) map.off("click", id, onClick);
    };
  }, [map, ready, onSelect]);
}
