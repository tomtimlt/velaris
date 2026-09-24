import type { ExpressionSpecification } from "maplibre-gl";
import { BRAND_GREEN } from "@/lib/brandColors";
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

/** Light-blue wash for the EU zone (not France, UK, or Switzerland). */
export const EU_ZONE_BLUE = "#7CB4F5";

/** @deprecated Hover used to recolor the Union; the zone is now blue at rest. */
export const EU_HOVER_BLUE = EU_ZONE_BLUE;

/**
 * One fill per consultable market, read off its flag: France dark blue, the
 * euro area light blue, US blue, Canada / Japan white, China / Switzerland
 * red. UK, Australia (brand green) and New Zealand keep their own tints.
 */
export const MARKET_FILL = {
  dark: {
    US: "#2563EB",
    CA: "#F5F5F5",
    EU: EU_ZONE_BLUE,
    FR: "#1E3A8A",
    UK: "#8B3A62",
    CH: "#D32F2F",
    CN: "#DE2910",
    JP: "#F5F5F5",
    AU: "#109757",
    NZ: "#1F6B4A",
  },
  light: {
    US: "#3B7BF0",
    CA: "#FFFFFF",
    EU: "#8EC0F8",
    FR: "#1E3A8A",
    UK: "#A85A7A",
    CH: "#E05555",
    CN: "#E04A34",
    JP: "#FFFFFF",
    AU: "#14B56A",
    NZ: "#3D8F68",
  },
} as const;

const RED_EDGE = "#EF4444";
const YELLOW_EDGE = "#FACC15";

/**
 * Hover outline per market, the flag's second colour: red around France,
 * Canada and Japan, yellow around the euro area and China, blue around the
 * US, white around Switzerland (dark grey by day, where white would vanish).
 * Markets not listed keep the brand-green hover.
 */
export const MARKET_HOVER_LINE = {
  dark: {
    US: "#60A5FA",
    CA: RED_EDGE,
    EU: YELLOW_EDGE,
    FR: RED_EDGE,
    CH: "#FFFFFF",
    CN: YELLOW_EDGE,
    JP: RED_EDGE,
  },
  light: {
    US: "#1D4ED8",
    CA: "#DC2626",
    EU: "#EAB308",
    FR: "#DC2626",
    CH: "#4A4C54",
    CN: "#EAB308",
    JP: "#DC2626",
  },
} as const;

/**
 * Consultable / EU-zone fill — a translucent wash of the market colour, no
 * flags: the country reads as tinted land rather than a solid sticker.
 */
export const FILL_OPACITY = 0.65;

/** A market's planisphere colour, so UI outside the map can key to it. */
export function marketFill(code: string, dark: boolean): string | undefined {
  const fills: Record<string, string> = dark ? MARKET_FILL.dark : MARKET_FILL.light;
  return fills[code];
}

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

/** Painted markets get the translucent wash; other land stays opaque. */
export function consultableFillOpacity(): ExpressionSpecification {
  return ["match", ["get", "iso2"], paintedIsos(), FILL_OPACITY, 1];
}

/**
 * Hover outline for one country — `iso2` resolved to its market's edge
 * colour, brand green for markets without one.
 */
export function hoverLineFor(dark: boolean): ExpressionSpecification {
  const edges: Record<string, string> = dark
    ? MARKET_HOVER_LINE.dark
    : MARKET_HOVER_LINE.light;
  const pairs: string[] = [];
  for (const iso of CONSULTABLE_NATIONAL_ISOS) {
    const edge = edges[ISO_TO_MARKET[iso]];
    if (edge) pairs.push(iso, edge);
  }
  return [
    "match",
    ["get", "iso2"],
    ...pairs,
    BRAND_GREEN,
  ] as unknown as ExpressionSpecification;
}

/** Euro-area hover outline — drawn on every member at once. */
export function euHoverLineFor(dark: boolean): string {
  return dark ? MARKET_HOVER_LINE.dark.EU : MARKET_HOVER_LINE.light.EU;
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

function asPolygons(
  geometry: Feature["geometry"] | null
): PolygonCoords[] {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  return [];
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
