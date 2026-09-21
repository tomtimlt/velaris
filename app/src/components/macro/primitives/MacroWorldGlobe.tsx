import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapMouseEvent,
  type StyleSpecification,
} from "maplibre-gl";
import type { FeatureCollection, Position } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { BRAND_GREEN, BRAND_GREEN_NEON } from "@/lib/brandColors";
import { regionFlagSrc } from "@/lib/flags";
import {
  CONSULTABLE_NATIONAL_ISOS,
  EU_ZONE_ISOS,
  MARKETS,
  PLANISPHERE_BOUNDS,
  PLANISPHERE_PADDING,
  consultableFillFor,
  consultableFillOpacity,
  detachFrenchGuiana,
  featureByIso,
  isoToMarket,
  isEuZoneIso,
  mainlandRing,
  marketIsos,
  markerFor,
  paintedIsos,
  type GlobeMarker,
} from "@/lib/macroWorldGlobe";
import {
  MAP_ATTRIBUTION,
  MAP_THEME,
} from "@/components/monitor/layers/layerStyles";
import { buildFlagOverlay } from "./flagOverlay";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

function isDarkMode(): boolean {
  return document.documentElement.classList.contains("dark");
}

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

const EMPTY_FC: FeatureCollection = { type: "FeatureCollection", features: [] };

function paintedLabelFilter(): ["!", ["in", ["get", "iso2"], ["literal", string[]]]] {
  return ["!", ["in", ["get", "iso2"], ["literal", paintedIsos()]]];
}

function buildStyle(dark: boolean): StyleSpecification {
  const pal = dark ? MAP_THEME.dark : MAP_THEME.light;
  return {
    version: 8,
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources: {
      countries: {
        type: "geojson",
        data: EMPTY_FC,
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
          "fill-color": consultableFillFor(dark),
          "fill-opacity": consultableFillOpacity(),
        },
      },
      {
        id: "countries-line",
        type: "line",
        source: "countries",
        paint: {
          "line-color": [
            "case",
            ["boolean", ["feature-state", "euHover"], false],
            "#93C5FD",
            ["boolean", ["feature-state", "locked"], false],
            BRAND_GREEN_NEON,
            ["boolean", ["feature-state", "hover"], false],
            BRAND_GREEN,
            pal.line,
          ],
          "line-width": [
            "case",
            ["boolean", ["feature-state", "euHover"], false],
            1.35,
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
        filter: paintedLabelFilter(),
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

function applyFeatureState(
  map: MapLibreMap,
  id: string,
  state: Record<string, boolean>
) {
  try {
    map.setFeatureState({ source: "countries", id }, state);
  } catch {
    /* source may not be ready */
  }
}

export default function MacroWorldGlobe({
  selected,
  onSelect,
  renderCard,
}: {
  selected: string | null;
  onSelect: (id: string | null) => void;
  renderCard?: (marker: GlobeMarker) => ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const hoverIsoRef = useRef<string | null>(null);
  const euHoverRef = useRef(false);
  const lockedRef = useRef<string[]>([]);
  const selectedRef = useRef(selected);
  const onSelectRef = useRef(onSelect);
  const fitWorldRef = useRef<(animate?: boolean) => void>(() => {});
  const [hoverMarket, setHoverMarket] = useState<string | null>(null);
  const [hoverIso, setHoverIso] = useState<string | null>(null);
  const [flagsReady, setFlagsReady] = useState(false);
  const flagsReadyRef = useRef(false);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    lockedRef.current = marketIsos(selected);
  }, [selected]);

  const positionCard = useCallback(() => {
    const card = cardRef.current;
    const map = mapRef.current;
    const wrap = wrapRef.current;
    if (!card || !map || !wrap) return;
    const marker = markerFor(selectedRef.current);
    if (!marker) {
      card.style.visibility = "hidden";
      return;
    }
    const p = map.project([marker.lon, marker.lat]);
    const width = wrap.clientWidth;
    const height = wrap.clientHeight;
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      p.x < -40 ||
      p.y < -40 ||
      p.x > width + 40 ||
      p.y > height + 40
    ) {
      card.style.visibility = "hidden";
      return;
    }
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const left = Math.min(Math.max(8, p.x - w / 2), Math.max(8, width - w - 8));
    const top = Math.min(
      Math.max(8, p.y - h - 18),
      Math.max(8, height - h - 8)
    );
    card.style.visibility = "visible";
    card.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }, []);

  useEffect(positionCard, [selected, ready, positionCard]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const map = new MapLibreMap({
      container: host,
      style: buildStyle(isDarkMode()),
      center: [10, 20],
      zoom: 1.3,
      minZoom: 0,
      maxZoom: 8,
      renderWorldCopies: false,
      dragRotate: false,
      pitch: 0,
      attributionControl: false,
      fadeDuration: 0,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    mapRef.current = map;
    try {
      map.touchZoomRotate.disableRotation();
    } catch {
      /* older builds */
    }

    const fitWorld = (animate = false) => {
      map.setMinZoom(0);
      map.fitBounds(PLANISPHERE_BOUNDS, {
        padding: PLANISPHERE_PADDING,
        duration: animate ? 450 : 0,
        essential: true,
      });
      map.once("idle", () => {
        map.setMinZoom(map.getZoom());
      });
    };
    fitWorldRef.current = fitWorld;

    const ro = new ResizeObserver(() => {
      requestAnimationFrame(() => {
        map.resize();
        if (map.getZoom() <= map.getMinZoom() + 0.12) fitWorld(false);
      });
    });
    ro.observe(host);

    const applyTheme = (dark: boolean) => {
      const pal = dark ? MAP_THEME.dark : MAP_THEME.light;
      if (!map.getLayer("background")) return;
      map.setPaintProperty("background", "background-color", pal.background);
      map.setPaintProperty(
        "countries-fill",
        "fill-color",
        consultableFillFor(dark)
      );
      map.setPaintProperty(
        "countries-fill",
        "fill-opacity",
        consultableFillOpacity()
      );
      map.setPaintProperty("countries-line", "line-color", [
        "case",
        ["boolean", ["feature-state", "euHover"], false],
        "#93C5FD",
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

    const setEuHover = (on: boolean) => {
      euHoverRef.current = on;
      for (const iso of EU_ZONE_ISOS) {
        applyFeatureState(map, iso, { euHover: on });
      }
    };

    const clearIsoHover = (iso: string | null) => {
      if (!iso) return;
      applyFeatureState(map, iso, { hover: false });
    };

    map.once("style.load", () => {
      try {
        map.setProjection({ type: "mercator" });
      } catch {
        /* default is already mercator */
      }
    });
    map.on("move", positionCard);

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
      const feats = map.queryRenderedFeatures(e.point, {
        layers: ["countries-fill"],
      });
      const iso = (feats[0]?.properties?.iso2 as string | undefined) ?? null;
      const market = isoToMarket(iso);
      map.getCanvas().style.cursor = market ? "pointer" : "grab";
      if (iso === hoverIsoRef.current) return;

      if (euHoverRef.current && !isEuZoneIso(iso)) setEuHover(false);
      if (hoverIsoRef.current && hoverIsoRef.current !== iso) {
        clearIsoHover(hoverIsoRef.current);
      }

      hoverIsoRef.current = iso;
      setHoverIso(iso);
      setHoverMarket(market);

      if (isEuZoneIso(iso)) {
        setEuHover(true);
        return;
      }
      if (iso && market && !lockedRef.current.includes(iso)) {
        applyFeatureState(map, iso, { hover: true });
      }
    });

    map.on("mouseout", () => {
      if (euHoverRef.current) setEuHover(false);
      if (hoverIsoRef.current) clearIsoHover(hoverIsoRef.current);
      hoverIsoRef.current = null;
      setHoverIso(null);
      setHoverMarket(null);
      map.getCanvas().style.cursor = "grab";
    });

    map.on("click", (e: MapMouseEvent) => {
      const feats = map.queryRenderedFeatures(e.point, {
        layers: ["countries-fill"],
      });
      const iso = feats[0]?.properties?.iso2 as string | undefined;
      const market = isoToMarket(iso);
      onSelectRef.current(market);
    });

    const debug = {
      project(lon: number, lat: number) {
        const p = map.project([lon, lat]);
        return { x: p.x, y: p.y };
      },
      featureState(iso: string) {
        try {
          return map.getFeatureState({ source: "countries", id: iso });
        } catch {
          return {};
        }
      },
      isoAt(x: number, y: number) {
        const hit = map.queryRenderedFeatures([x, y], {
          layers: ["countries-fill"],
        });
        return (hit[0]?.properties?.iso2 as string | undefined) ?? null;
      },
      jumpTo(lon: number, lat: number, zoom: number) {
        map.jumpTo({ center: [lon, lat], zoom });
      },
      clickLonLat(lon: number, lat: number) {
        const canvas = map.getCanvas();
        const rect = canvas.getBoundingClientRect();
        const p = map.project([lon, lat]);
        canvas.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            clientX: rect.left + p.x,
            clientY: rect.top + p.y,
            view: window,
          })
        );
      },
      hoverIso: () => hoverIsoRef.current,
      hoverMarket: () => isoToMarket(hoverIsoRef.current),
      euHover: () => euHoverRef.current,
      flagsReady: () => flagsReadyRef.current,
      projection: () => "planisphere",
      fitWorld() {
        fitWorld(false);
      },
    };
    (
      window as Window & { __velarisMacroGlobe?: typeof debug }
    ).__velarisMacroGlobe = debug;

    let cancelled = false;

    /**
     * A national market gets its own flag over its own mainland shape. The
     * EU zone is different on purpose: it is one bloc, so it gets one EU
     * flag stretched across every member's combined shape — the emblem
     * lands wherever it geometrically falls (typically central Europe) and
     * every other member just shows the plain part of the same flag, the
     * way one paper map prints a single flag over a multi-country region
     * rather than repeating a shrunk copy of it in each member. Either way
     * the flag is the only colour a painted country shows: the flat market
     * fill's opacity is 0 for every painted iso (see `consultableFillOpacity`),
     * so a slow decode or a failed source add just leaves that spot
     * unpainted for a beat rather than reverting to a flat colour.
     */
    const paintFlags = async (fc: FeatureCollection) => {
      const marketCodes = new Set(
        paintedIsos()
          .map(iso => isoToMarket(iso))
          .filter((code): code is string => code != null)
      );
      const images = new Map<string, HTMLImageElement>();
      await Promise.all(
        [...marketCodes].map(async code => {
          const src = regionFlagSrc(code);
          if (!src) return;
          const img = new Image();
          img.src = src;
          try {
            await img.decode();
            if (!cancelled) images.set(code, img);
          } catch {
            /* flag asset failed to decode — that market stays unpainted */
          }
        })
      );
      if (cancelled || !map.getLayer("countries-line")) return;

      const addOverlay = (id: string, rings: Position[][], img: HTMLImageElement) => {
        if (rings.length === 0) return false;
        const overlay = buildFlagOverlay(rings, img);
        if (!overlay) return false;
        const sourceId = `flag-${id}`;
        if (map.getSource(sourceId)) return false;
        try {
          map.addSource(sourceId, {
            type: "image",
            url: overlay.dataUrl,
            coordinates: overlay.coordinates,
          });
          map.addLayer(
            {
              id: `${sourceId}-layer`,
              type: "raster",
              source: sourceId,
              paint: { "raster-fade-duration": 0 },
            },
            "countries-line"
          );
          return true;
        } catch {
          /* map torn down mid-loop, or layer already exists */
          return false;
        }
      };

      let painted = 0;
      for (const iso of CONSULTABLE_NATIONAL_ISOS) {
        const marketCode = isoToMarket(iso);
        const img = marketCode ? images.get(marketCode) : undefined;
        if (!img) continue;
        const ring = mainlandRing(featureByIso(fc, iso)?.geometry ?? null);
        if (!ring) continue;
        if (addOverlay(iso, [ring], img)) painted++;
      }

      const euImg = images.get("EU");
      if (euImg) {
        const euRings = EU_ZONE_ISOS.map(iso =>
          mainlandRing(featureByIso(fc, iso)?.geometry ?? null)
        ).filter((ring): ring is Position[] => ring != null);
        if (addOverlay("EU", euRings, euImg)) painted++;
      }

      if (painted > 0 && !cancelled) {
        flagsReadyRef.current = true;
        setFlagsReady(true);
      }
    };

    const boot = async () => {
      try {
        const [raw] = await Promise.all([
          fetch("/geo/countries-110m.geojson").then(r => r.json()) as Promise<FeatureCollection>,
          new Promise<void>(resolve => {
            if (map.loaded()) resolve();
            else map.once("load", () => resolve());
          }),
        ]);
        if (cancelled) return;
        const fc = detachFrenchGuiana(raw);
        const src = map.getSource("countries") as GeoJSONSource | undefined;
        src?.setData(fc);
        fitWorld(false);
        map.once("idle", () => {
          if (cancelled) return;
          setReady(true);
        });
        void paintFlags(fc);
      } catch {
        if (!cancelled) setReady(true);
      }
    };
    void boot();

    return () => {
      cancelled = true;
      setReady(false);
      ro.disconnect();
      themeObserver.disconnect();
      delete (window as Window & { __velarisMacroGlobe?: typeof debug })
        .__velarisMacroGlobe;
      map.remove();
      mapRef.current = null;
    };
  }, [positionCard]);

  const prevLocked = useRef<string[]>([]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const apply = (id: string, on: boolean) => {
      applyFeatureState(
        map,
        id,
        on ? { locked: true, hover: false } : { locked: false }
      );
    };
    for (const id of prevLocked.current) {
      if (!lockedRef.current.includes(id)) apply(id, false);
    }
    for (const id of lockedRef.current) apply(id, true);
    prevLocked.current = [...lockedRef.current];
  }, [selected, ready]);

  const selectedMarker = markerFor(selected);
  const euHover = isEuZoneIso(hoverIso);

  const resetView = () => {
    fitWorldRef.current(true);
  };

  return (
    <div
      ref={wrapRef}
      className="relative min-h-0 flex-1 overflow-hidden bg-bg-app"
      data-macro-world-globe="1"
      data-projection="planisphere"
      data-globe-ready={ready ? "true" : "false"}
      data-flags-ready={flagsReady ? "true" : "false"}
      data-hover-iso={hoverIso ?? ""}
      data-hover-market={hoverMarket ?? ""}
      data-eu-hover={euHover ? "true" : "false"}
      data-selected={selected ?? ""}
    >
      <div ref={hostRef} className="absolute inset-0 h-full w-full" />
      {ready && (
        <button
          type="button"
          onClick={resetView}
          className="absolute bottom-[108px] right-2.5 z-10 border border-border bg-bg-panel/90 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-text-secondary hover:text-text-primary"
        >
          Reset
        </button>
      )}

      <div className="sr-only">
        {MARKETS.map(m => (
          <button key={m.id} type="button" onClick={() => onSelect(m.id)}>
            {m.label}
          </button>
        ))}
      </div>

      {selectedMarker && renderCard && (
        <div
          ref={cardRef}
          style={{ visibility: "hidden" }}
          className="pointer-events-auto absolute left-0 top-0 z-20 w-[240px]"
        >
          {renderCard(selectedMarker)}
        </div>
      )}
    </div>
  );
}

export type { GlobeMarker };
