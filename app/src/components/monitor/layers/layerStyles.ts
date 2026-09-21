import type { ExpressionSpecification } from "maplibre-gl";
import {
  IMPORTANCE_COLOR,
  MIL_COLOR,
  POP_COLORS,
  QUAKE_COLOR,
} from "../shared";

export const POP_FILL_MATCH: ExpressionSpecification = [
  "match",
  ["coalesce", ["feature-state", "popBand"], -1],
  0,
  POP_COLORS[0],
  1,
  POP_COLORS[1],
  2,
  POP_COLORS[2],
  3,
  POP_COLORS[3],
  4,
  POP_COLORS[4],
  5,
  POP_COLORS[5],
  "#000000",
];

/** Base map chrome — everything that isn't a data overlay. Swaps with day/night. */
export const MAP_THEME = {
  dark: {
    background: "#000000",
    fillDefault: "#000000",
    fillHover: "#1E2A16",
    fillLocked: "#2A3B1B",
    line: "#33343D",
    continentLabel: "#6A6C76",
    countryLabel: "#8A8C96",
    labelHalo: "#000000",
  },
  light: {
    background: "#F3F3F3",
    fillDefault: "#E4E4E1",
    fillHover: "#DFF3B8",
    fillLocked: "#CBEB8E",
    line: "#C6C6C1",
    continentLabel: "#8C8C86",
    countryLabel: "#6B6B66",
    labelHalo: "#F3F3F3",
  },
} as const;

export function countryFillFor(dark: boolean): ExpressionSpecification {
  const pal = dark ? MAP_THEME.dark : MAP_THEME.light;
  return [
    "case",
    ["boolean", ["feature-state", "locked"], false],
    pal.fillLocked,
    ["boolean", ["feature-state", "hover"], false],
    pal.fillHover,
    ["!=", ["coalesce", ["feature-state", "popBand"], -1], -1],
    POP_FILL_MATCH,
    pal.fillDefault,
  ];
}

export const QUAKE_CLUSTER_COLOR: ExpressionSpecification = [
  "step",
  ["coalesce", ["get", "maxMag"], 0],
  QUAKE_COLOR.LIGHT,
  4.5,
  QUAKE_COLOR.MODERATE,
  5.5,
  QUAKE_COLOR.STRONG,
  6.5,
  QUAKE_COLOR.MAJOR,
];

export const NEWS_CLUSTER_COLOR: ExpressionSpecification = [
  "step",
  ["coalesce", ["get", "maxRank"], 0],
  IMPORTANCE_COLOR.info,
  1,
  IMPORTANCE_COLOR.low,
  2,
  IMPORTANCE_COLOR.medium,
  3,
  IMPORTANCE_COLOR.high,
  4,
  IMPORTANCE_COLOR.critical,
];

export const MIL_CLUSTER_COLOR: ExpressionSpecification = [
  "case",
  [">=", ["coalesce", ["get", "hot"], 0], 10],
  MIL_COLOR.fighter,
  MIL_COLOR.attack,
];

export const MAP_ATTRIBUTION =
  "USGS · adsb.lol · World Bank · OEC/CEPII · Natural Earth";
