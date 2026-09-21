import type { ExpressionSpecification } from "maplibre-gl";
import type { Feature, FeatureCollection, Polygon, Position } from "geojson";

/** Same chrome as Monitor `MAP_THEME` — unpainted countries match that globe. */
const FILL_DEFAULT = {
  dark: "#000000",
  light: "#E4E4E1",
} as const;

/**
 * Macro World consultable markets.
 *
 * Ids match the world router. The euro-area zone is every EU member that does
 * not have its own consultable page (France). UK and Switzerland stay national.
 */
export type GlobeMarker = {
  id: string;
  label: string;
  lon: number;
  lat: number;
};

export const MARKETS: GlobeMarker[] = [
  { id: "US", label: "United States", lon: -99.06, lat: 39.502 },
  { id: "CA", label: "Canada", lon: -101.57, lat: 57.749 },
  { id: "EU", label: "Euro Area", lon: 10.45, lat: 51.16 },
  { id: "FR", label: "France", lon: 2.339, lat: 46.606 },
  { id: "UK", label: "United Kingdom", lon: -2.658, lat: 53.883 },
  { id: "CH", label: "Switzerland", lon: 8.118, lat: 46.792 },
  { id: "CN", label: "China", lon: 103.865, lat: 36.609 },
  { id: "JP", label: "Japan", lon: 136.882, lat: 36.019 },
  { id: "AU", label: "Australia", lon: 134.376, lat: -25.561 },
  { id: "NZ", label: "New Zealand", lon: 170.513, lat: -43.986 },
];

export const MARKET_IDS = MARKETS.map(m => m.id);

/**
 * Flat world frame for Macro World. Tight enough that continents fill the
 * panel, wide enough that Alaska, New Zealand, and Chile stay on-screen.
 */
export const PLANISPHERE_BOUNDS: [[number, number], [number, number]] = [
  [-172, -56],
  [179.8, 75],
];

export const PLANISPHERE_MAX_BOUNDS: [[number, number], [number, number]] = [
  [-180, -70],
  [180, 85],
];

export const PLANISPHERE_PADDING = {
  top: 28,
  bottom: 56,
  left: 24,
  right: 24,
} as const;

/**
 * National consultable ISO2 codes. These keep their own colour and are
 * never absorbed into the EU zone, even when the country is an EU member.
 */
export const CONSULTABLE_NATIONAL_ISOS = [
  "US",
  "CA",
  "FR",
  "GB",
  "CH",
  "CN",
  "JP",
  "AU",
  "NZ",
] as const;

/**
 * Every EU member we can paint. Malta is listed even though 110m Natural Earth
 * omits it.
 */
export const EU_MEMBER_ISOS = [
  "AT",
  "BE",
  "BG",
  "HR",
  "CY",
  "CZ",
  "DK",
  "EE",
  "FI",
  "FR",
  "DE",
  "GR",
  "HU",
  "IE",
  "IT",
  "LV",
  "LT",
  "LU",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SK",
  "SI",
  "ES",
  "SE",
] as const;

/** EU members that are not a national consultable market — the euro-area zone. */
export const EU_ZONE_ISOS = EU_MEMBER_ISOS.filter(
  iso =>
    !(CONSULTABLE_NATIONAL_ISOS as readonly string[]).includes(iso)
) as Exclude<(typeof EU_MEMBER_ISOS)[number], "FR">[];

/** Blue wash for the EU zone (not France, UK, or Switzerland). */
export const EU_ZONE_BLUE = "#2F6FED";

/** @deprecated Hover used to recolor the Union; the zone is now blue at rest. */
export const EU_HOVER_BLUE = EU_ZONE_BLUE;

/**
 * One symbolic fill per consultable market. France stays warm so it reads
 * apart from the EU blue zone. Australia uses brand green.
 */
export const MARKET_FILL = {
  dark: {
    US: "#3B6EA8",
    CA: "#C4423A",
    EU: EU_ZONE_BLUE,
    FR: "#C45C26",
    UK: "#8B3A62",
    CH: "#D32F2F",
    CN: "#D4A017",
    JP: "#C2183B",
    AU: "#109757",
    NZ: "#1F6B4A",
  },
  light: {
    US: "#5B8EC4",
    CA: "#D45A52",
    EU: "#5B8FE8",
    FR: "#D47848",
    UK: "#A85A7A",
    CH: "#E05555",
    CN: "#E0B84A",
    JP: "#D44A62",
    AU: "#14B56A",
    NZ: "#3D8F68",
  },
} as const;

const ISO_TO_MARKET: Record<string, string> = {
  US: "US",
  CA: "CA",
  FR: "FR",
  GB: "UK",
  CH: "CH",
  CN: "CN",
  JP: "JP",
  AU: "AU",
  NZ: "NZ",
};

for (const iso of EU_ZONE_ISOS) {
  ISO_TO_MARKET[iso] = "EU";
}

export function isoToMarket(iso: string | null | undefined): string | null {
  if (!iso) return null;
  return ISO_TO_MARKET[iso] ?? null;
}

export function isConsultableIso(iso: string | null | undefined): boolean {
  return isoToMarket(iso) != null;
}

export function isEuZoneIso(iso: string | null | undefined): boolean {
  return iso != null && ISO_TO_MARKET[iso] === "EU";
}

export function isEuMemberIso(iso: string | null | undefined): boolean {
  return iso != null && (EU_MEMBER_ISOS as readonly string[]).includes(iso);
}

export function isNationalConsultableIso(
  iso: string | null | undefined
): boolean {
  return (
    iso != null &&
    (CONSULTABLE_NATIONAL_ISOS as readonly string[]).includes(iso)
  );
}

/** ISO2 codes that receive a tinted fill. */
export function paintedIsos(): string[] {
  return [...CONSULTABLE_NATIONAL_ISOS, ...EU_ZONE_ISOS];
}

/** Polygons that light up as selected for a market id. */
export function marketIsos(code: string | null | undefined): string[] {
  if (!code) return [];
  if (code === "EU") return [...EU_ZONE_ISOS];
  if (code === "UK") return ["GB"];
  if (MARKET_IDS.includes(code)) return [code];
  return [];
}

export function markerFor(code: string | null | undefined): GlobeMarker | null {
  if (!code) return null;
  return MARKETS.find(m => m.id === code) ?? null;
}

export function consultableFillFor(dark: boolean): ExpressionSpecification {
  const fills = dark ? MARKET_FILL.dark : MARKET_FILL.light;
  const fillDefault = dark ? FILL_DEFAULT.dark : FILL_DEFAULT.light;
  return [
    "match",
    ["get", "iso2"],
    "US",
    fills.US,
    "CA",
    fills.CA,
    "FR",
    fills.FR,
    "GB",
    fills.UK,
    "CH",
    fills.CH,
    "CN",
    fills.CN,
    "JP",
    fills.JP,
    "AU",
    fills.AU,
    "NZ",
    fills.NZ,
    [...EU_ZONE_ISOS],
    fills.EU,
    fillDefault,
  ];
}

/**
 * Painted markets are shown by their flag overlay alone now — no flat tint
 * underneath it, and none left showing on the sliver a country's own flag
 * overlay doesn't cover (a small outlying island, or a slow flag decode).
 */
export function consultableFillOpacity(): ExpressionSpecification {
  return ["match", ["get", "iso2"], paintedIsos(), 0, 1];
}

export type PolygonCoords = Position[][];

export const GUYANE_MAX_LON = -40;
export const GUYANE_MAX_LAT = 20;

export function isFrenchGuianaPolygon(polygon: PolygonCoords): boolean {
  const ring = polygon[0];
  if (!ring?.length) return false;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const pos of ring) {
    const lon = pos[0];
    const lat = pos[1];
    if (lon > maxLon) maxLon = lon;
    if (lat > maxLat) maxLat = lat;
  }
  return maxLon < GUYANE_MAX_LON || maxLat < GUYANE_MAX_LAT;
}

export function asPolygons(
  geometry: Feature["geometry"] | null
): PolygonCoords[] {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

export type LonLatBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};

export function ringBounds(ring: Position[]): LonLatBounds {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [lon, lat] of ring) {
    if (lon < west) west = lon;
    if (lon > east) east = lon;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  return { west, south, east, north };
}

/**
 * A country's mainland — its exterior ring with the largest bounding-box
 * area. Flag overlays clip to this one ring rather than every polygon, so a
 * flag drawn across e.g. the continental US isn't squeezed down to fit
 * Alaska and Hawaii into the same frame; those outlying rings simply keep
 * the flat market fill underneath.
 */
export function mainlandRing(geometry: Feature["geometry"] | null): Position[] | null {
  let best: Position[] | null = null;
  let bestArea = -Infinity;
  for (const polygon of asPolygons(geometry)) {
    const ring = polygon[0];
    if (!ring?.length) continue;
    const { west, south, east, north } = ringBounds(ring);
    const area = (east - west) * (north - south);
    if (area > bestArea) {
      bestArea = area;
      best = ring;
    }
  }
  return best;
}

function geometryFromPolygons(polygons: PolygonCoords[]): Polygon | Feature["geometry"] {
  if (polygons.length === 1) {
    return { type: "Polygon", coordinates: polygons[0] };
  }
  return { type: "MultiPolygon", coordinates: polygons };
}

/**
 * Natural Earth 110m folds Guyane into France. Macro World must not paint it
 * as France — keep metropolitan France + Corsica, and re-emit Guyane as GF
 * so it still looks like land, just not consultable.
 */
export function detachFrenchGuiana(
  fc: FeatureCollection
): FeatureCollection {
  const features: Feature[] = [];
  for (const feature of fc.features) {
    const iso = feature.properties?.iso2 as string | undefined;
    if (iso !== "FR") {
      features.push(feature);
      continue;
    }
    const polygons = asPolygons(feature.geometry);
    const metro: PolygonCoords[] = [];
    const guyane: PolygonCoords[] = [];
    for (const poly of polygons) {
      if (isFrenchGuianaPolygon(poly)) guyane.push(poly);
      else metro.push(poly);
    }
    if (metro.length) {
      features.push({
        ...feature,
        geometry: geometryFromPolygons(metro),
      });
    }
    if (guyane.length) {
      features.push({
        type: "Feature",
        properties: {
          ...(feature.properties ?? {}),
          iso2: "GF",
          iso3: "GUF",
          name: "French Guiana",
          name_fr: "Guyane",
          lon: -53.1,
          lat: 3.9,
        },
        geometry: geometryFromPolygons(guyane),
      });
    }
  }
  return { type: "FeatureCollection", features };
}

export function featureByIso(
  fc: FeatureCollection,
  iso: string
): Feature | undefined {
  return fc.features.find(f => f.properties?.iso2 === iso);
}
