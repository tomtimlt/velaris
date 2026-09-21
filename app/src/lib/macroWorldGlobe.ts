import type { ExpressionSpecification } from "maplibre-gl";

/** Same chrome as Monitor `MAP_THEME` — unpainted countries match that globe. */
const FILL_DEFAULT = {
  dark: "#1B1C22",
  light: "#E4E4E1",
} as const;

/**
 * Macro World consultable markets.
 *
 * Ids match the world router. The euro-area "country" is not on the map, so
 * its click/hover zone sits on Eastern Europe — Poland through the Balkans
 * and the Baltics — far enough from France that the two stay separate.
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
  { id: "EU", label: "Euro Area", lon: 24.94, lat: 45.86 },
  { id: "FR", label: "France", lon: 2.339, lat: 46.606 },
  { id: "UK", label: "United Kingdom", lon: -2.658, lat: 53.883 },
  { id: "CH", label: "Switzerland", lon: 8.118, lat: 46.792 },
  { id: "CN", label: "China", lon: 103.865, lat: 36.609 },
  { id: "JP", label: "Japan", lon: 136.882, lat: 36.019 },
  { id: "AU", label: "Australia", lon: 134.376, lat: -25.561 },
  { id: "NZ", label: "New Zealand", lon: 170.513, lat: -43.986 },
];

export const MARKET_IDS = MARKETS.map(m => m.id);

/** Eastern Europe polygons that stand in for the euro area. */
export const EU_ZONE_ISOS = [
  "PL",
  "CZ",
  "SK",
  "HU",
  "RO",
  "BG",
  "HR",
  "SI",
  "EE",
  "LV",
  "LT",
] as const;

/**
 * Every EU member we can paint. Hovering the eastern zone fills these blue,
 * including France — which otherwise keeps its own consultable colour.
 * Malta is listed even though 110m Natural Earth omits it.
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

/** Hover wash for the whole Union — not a market fill, so France can revert. */
export const EU_HOVER_BLUE = "#2F6FED";

/**
 * One symbolic fill per consultable market. France is warm on purpose: the
 * EU hover is blue, so the revert is visible. Australia uses brand green.
 */
export const MARKET_FILL = {
  dark: {
    US: "#3B6EA8",
    CA: "#C4423A",
    EU: "#6B4C9A",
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
    EU: "#8B6BB5",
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
    "case",
    ["boolean", ["feature-state", "euHover"], false],
    EU_HOVER_BLUE,
    [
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
    ],
  ];
}
