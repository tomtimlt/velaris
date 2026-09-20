import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type MapMouseEvent,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { BRAND_GREEN, BRAND_GREEN_NEON } from "@/lib/brandColors";
import { OBJECT_LAYER_IDS, type Projection } from "./shared";
import {
  MAP_ATTRIBUTION,
  MAP_THEME,
  countryFillFor,
} from "./layers/layerStyles";
import { MapContext } from "./mapContext";

function isDarkMode(): boolean {
  return document.documentElement.classList.contains("dark");
}

// v6 worker is a sibling ESM file; Vite's dep optimizer does not emit it.
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const CONTINENTS = {
  type: "FeatureCollection" as const,
  features: [
    {
      type: "Feature" as const,
      properties: { name: "NORTH AMERICA" },
      geometry: { type: "Point" as const, coordinates: [-100, 54] },
    },
    {
      type: "Feature" as const,
      properties: { name: "SOUTH AMERICA" },
      geometry: { type: "Point" as const, coordinates: [-58, -14] },
    },
    {
      type: "Feature" as const,
      properties: { name: "EUROPE" },
      geometry: { type: "Point" as const, coordinates: [15, 51] },
    },
    {
      type: "Feature" as const,
      properties: { name: "AFRICA" },
      geometry: { type: "Point" as const, coordinates: [20, 2] },
    },
    {
      type: "Feature" as const,
      properties: { name: "ASIA" },
      geometry: { type: "Point" as const, coordinates: [90, 45] },
    },
    {
      type: "Feature" as const,
      properties: { name: "OCEANIA" },
      geometry: { type: "Point" as const, coordinates: [134, -25] },
    },
  ],
};

function buildStyle(dark: boolean): StyleSpecification {
  const pal = dark ? MAP_THEME.dark : MAP_THEME.light;
  return {
    version: 8,
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources: {
      countries: {
        type: "geojson",
        data: "/geo/countries-110m.geojson",
        promoteId: "iso2",
      },
      continents: { type: "geojson", data: CONTINENTS },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": pal.background },
      },
      {
        id: "countries-fill",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": countryFillFor(dark),
          "fill-opacity": 1,
        },
      },
      {
        id: "countries-line",
        type: "line",
        source: "countries",
        paint: {
          "line-color": [
            "case",
            ["boolean", ["feature-state", "locked"], false],
            BRAND_GREEN_NEON,
            ["boolean", ["feature-state", "hover"], false],
            BRAND_GREEN,
            pal.line,
          ],
          "line-width": [
            "case",
            ["boolean", ["feature-state", "locked"], false],
            1.7,
            ["boolean", ["feature-state", "hover"], false],
            1.25,
            1.05,
          ],
          "line-opacity": 0.9,
        },
      },
      {
        id: "continent-labels",
        type: "symbol",
        source: "continents",
        maxzoom: 3.2,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular", "Arial Unicode MS Regular"],
          "text-size": 13,
          "text-letter-spacing": 0.18,
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": pal.continentLabel,
          "text-opacity": 0.85,
        },
      },
      {
        id: "country-labels",
        type: "symbol",
        source: "countries",
        minzoom: 2.6,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Open Sans Regular", "Arial Unicode MS Regular"],
          "text-size": 11,
          "text-max-width": 8,
          "text-padding": 4,
        },
        paint: {
          "text-color": pal.countryLabel,
          "text-halo-color": pal.labelHalo,
          "text-halo-width": 1.2,
        },
      },
    ],
  };
}

export default function MapCanvas({
  projection,
  hoveredIso,
  lockedIsos,
  onCountryHover,
  onCountryClick,
  onVoidClick,
  children,
}: {
  projection: Projection;
  hoveredIso: string | null;
  lockedIsos: string[];
  onCountryHover: (iso2: string | null) => void;
  onCountryClick: (iso2: string, additive: boolean) => void;
  onVoidClick: () => void;
  children?: ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const hoverRef = useRef<string | null>(null);
  const lockedRef = useRef<string[]>([]);
  const handlersRef = useRef({ onCountryHover, onCountryClick, onVoidClick });

  useEffect(() => {
    hoverRef.current = hoveredIso;
  }, [hoveredIso]);
  useEffect(() => {
    lockedRef.current = lockedIsos;
  }, [lockedIsos]);
  useEffect(() => {
    handlersRef.current = { onCountryHover, onCountryClick, onVoidClick };
  }, [onCountryHover, onCountryClick, onVoidClick]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const map = new MapLibreMap({
      container: host,
      style: buildStyle(isDarkMode()),
      center: [15, 20],
      zoom: 1.6,
      minZoom: 0.8,
      maxZoom: 8,
      attributionControl: false,
      fadeDuration: 0,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    mapRef.current = map;

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(host);

    // Base map chrome doesn't read CSS variables (MapLibre paint props are
    // plain values), so re-paint it by hand when the day/night class flips.
    const applyTheme = (dark: boolean) => {
      const pal = dark ? MAP_THEME.dark : MAP_THEME.light;
      if (!map.getLayer("background")) return;
      map.setPaintProperty("background", "background-color", pal.background);
      map.setPaintProperty(
        "countries-fill",
        "fill-color",
        countryFillFor(dark)
      );
      map.setPaintProperty("countries-line", "line-color", [
        "case",
        ["boolean", ["feature-state", "locked"], false],
        BRAND_GREEN_NEON,
        ["boolean", ["feature-state", "hover"], false],
        BRAND_GREEN,
        pal.line,
      ]);
      map.setPaintProperty(
        "continent-labels",
        "text-color",
        pal.continentLabel
      );
      map.setPaintProperty("country-labels", "text-color", pal.countryLabel);
      map.setPaintProperty("country-labels", "text-halo-color", pal.labelHalo);
    };
    const themeObserver = new MutationObserver(() => applyTheme(isDarkMode()));
    themeObserver.observe(document.documentElement, {
      attributeFilter: ["class"],
    });

    const applyState = (
      id: string | null,
      key: "hover" | "locked",
      on: boolean
    ) => {
      if (!id) return;
      try {
        map.setFeatureState({ source: "countries", id }, { [key]: on });
      } catch {
        /* source may not be ready */
      }
    };

    const onReady = () => {
      try {
        map.setProjection({
          type: projection === "globe" ? "globe" : "mercator",
        });
      } catch {
        /* globe requires a loaded style */
      }
      setReady(true);
    };
    map.once("style.load", onReady);

    map.addControl(
      new NavigationControl({ showCompass: false, visualizePitch: false }),
      "bottom-right"
    );
    map.addControl(
      new ScaleControl({ maxWidth: 120, unit: "metric" }),
      "bottom-left"
    );
    map.addControl(
      new AttributionControl({
        compact: true,
        customAttribution: MAP_ATTRIBUTION,
      }),
      "bottom-right"
    );

    map.on("mousemove", (e: MapMouseEvent) => {
      const existing = OBJECT_LAYER_IDS.filter(id => map.getLayer(id));
      const obj = existing.length
        ? map.queryRenderedFeatures(e.point, { layers: [...existing] })
        : [];
      if (obj.length) {
        map.getCanvas().style.cursor = "pointer";
        const onlyTrade = obj.every(f => f.layer.id.startsWith("trade-arc"));
        if (!onlyTrade) {
          if (
            hoverRef.current &&
            !lockedRef.current.includes(hoverRef.current)
          ) {
            applyState(hoverRef.current, "hover", false);
          }
          handlersRef.current.onCountryHover(null);
        }
        return;
      }
      const feats = map.queryRenderedFeatures(e.point, {
        layers: ["countries-fill"],
      });
      const iso = (feats[0]?.properties?.iso2 as string | undefined) ?? null;
      map.getCanvas().style.cursor = iso ? "pointer" : "grab";
      if (iso === hoverRef.current) return;
      if (hoverRef.current && !lockedRef.current.includes(hoverRef.current)) {
        applyState(hoverRef.current, "hover", false);
      }
      if (iso && !lockedRef.current.includes(iso))
        applyState(iso, "hover", true);
      handlersRef.current.onCountryHover(iso);
    });

    map.on("mouseout", () => {
      if (hoverRef.current && !lockedRef.current.includes(hoverRef.current)) {
        applyState(hoverRef.current, "hover", false);
      }
      handlersRef.current.onCountryHover(null);
    });

    map.on("click", (e: MapMouseEvent) => {
      const existing = OBJECT_LAYER_IDS.filter(id => map.getLayer(id));
      const obj = existing.length
        ? map.queryRenderedFeatures(e.point, { layers: [...existing] })
        : [];
      if (obj.length) return;
      const feats = map.queryRenderedFeatures(e.point, {
        layers: ["countries-fill"],
      });
      const iso = feats[0]?.properties?.iso2 as string | undefined;
      if (iso) {
        const native = e.originalEvent as MouseEvent | PointerEvent | undefined;
        const additive = Boolean(native && (native.ctrlKey || native.metaKey));
        handlersRef.current.onCountryClick(iso, additive);
        return;
      }
      handlersRef.current.onVoidClick();
    });

    return () => {
      setReady(false);
      ro.disconnect();
      themeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // projection is applied in a separate effect so the map is not rebuilt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    try {
      map.setProjection({
        type: projection === "globe" ? "globe" : "mercator",
      });
    } catch {
      /* globe requires a loaded style */
    }
  }, [projection, ready]);

  const prevLocked = useRef<string[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const apply = (id: string, on: boolean) => {
      try {
        map.setFeatureState(
          { source: "countries", id },
          on ? { locked: true, hover: false } : { locked: false }
        );
      } catch {
        /* ignore */
      }
    };
    for (const id of prevLocked.current) {
      if (!lockedIsos.includes(id)) apply(id, false);
    }
    for (const id of lockedIsos) apply(id, true);
    prevLocked.current = lockedIsos;
  }, [lockedIsos, ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handlersRef.current.onVoidClick();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ctx = useMemo(() => ({ map: mapRef.current, ready }), [ready]);

  const resetView = () => {
    mapRef.current?.easeTo({ center: [15, 20], zoom: 1.6, duration: 500 });
  };

  return (
    <MapContext.Provider value={ctx}>
      <div className="absolute inset-0">
        <div ref={hostRef} className="h-full w-full" />
        {ready && (
          <button
            type="button"
            onClick={resetView}
            className="absolute bottom-[108px] right-2.5 z-10 border border-border bg-bg-panel/90 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-text-secondary hover:text-text-primary"
          >
            Reset
          </button>
        )}
      </div>
      {ready ? children : null}
    </MapContext.Provider>
  );
}
