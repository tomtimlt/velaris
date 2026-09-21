import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MAP_THEME } from "@/components/monitor/layers/layerStyles";
import { BRAND_GREEN } from "@/lib/brandColors";
import {
  CONSULTABLE_NATIONAL_ISOS,
  EU_HOVER_BLUE,
  EU_MEMBER_ISOS,
  EU_ZONE_BLUE,
  EU_ZONE_ISOS,
  FILL_OPACITY,
  MARKET_FILL,
  MARKET_IDS,
  MARKETS,
  PLANISPHERE_BOUNDS,
  consultableFillFor,
  consultableFillOpacity,
  detachFrenchGuiana,
  featureByIso,
  isConsultableIso,
  isEuMemberIso,
  isEuZoneIso,
  isFrenchGuianaPolygon,
  isoToMarket,
  mainlandRing,
  marketIsos,
  markerFor,
  paintedIsos,
  ringBounds,
} from "./macroWorldGlobe";
import type { FeatureCollection, Position } from "geojson";

const countries = JSON.parse(
  readFileSync(
    path.resolve(import.meta.dirname, "../../public/geo/countries-110m.geojson"),
    "utf8"
  )
) as FeatureCollection;

describe("Macro World consultable countries", () => {
  it("keeps the ten world-router markets", () => {
    expect(MARKET_IDS).toEqual([
      "US",
      "CA",
      "EU",
      "FR",
      "UK",
      "CH",
      "CN",
      "JP",
      "AU",
      "NZ",
    ]);
    const eu = markerFor("EU");
    expect(eu).not.toBeNull();
    expect(eu!.lon).toBeGreaterThan(4);
    expect(eu!.lon).toBeLessThan(16);
    expect(eu!.lat).toBeGreaterThan(45);
    expect(eu!.lat).toBeLessThan(55);
  });

  it("fits a planisphere that keeps every consultable market on screen", () => {
    const [[west, south], [east, north]] = PLANISPHERE_BOUNDS;
    expect(west).toBeLessThan(-140);
    expect(east).toBeGreaterThan(170);
    expect(south).toBeLessThan(-40);
    expect(north).toBeGreaterThan(70);
    for (const m of MARKETS) {
      expect(m.lon).toBeGreaterThan(west);
      expect(m.lon).toBeLessThan(east);
      expect(m.lat).toBeGreaterThan(south);
      expect(m.lat).toBeLessThan(north);
    }
  });

  it("maps every EU member except consultable nationals to the euro-area zone", () => {
    expect(isoToMarket("US")).toBe("US");
    expect(isoToMarket("GB")).toBe("UK");
    expect(isoToMarket("FR")).toBe("FR");
    expect(isoToMarket("CH")).toBe("CH");
    expect(isoToMarket("PL")).toBe("EU");
    expect(isoToMarket("DE")).toBe("EU");
    expect(isoToMarket("IT")).toBe("EU");
    expect(isoToMarket("ES")).toBe("EU");
    expect(isoToMarket("NL")).toBe("EU");
    expect(isoToMarket("AT")).toBe("EU");
    expect(isoToMarket("SE")).toBe("EU");
    expect(isoToMarket("IE")).toBe("EU");
    expect(isConsultableIso("DE")).toBe(true);
    expect(isConsultableIso("FR")).toBe(true);
    expect(isConsultableIso("GF")).toBe(false);
  });

  it("does not treat non-EU land as clickable", () => {
    expect(isoToMarket("NO")).toBeNull();
    expect(isoToMarket("BR")).toBeNull();
    expect(isoToMarket("RU")).toBeNull();
    expect(isoToMarket("MX")).toBeNull();
  });

  it("paints the whole Union blue except France / UK / Switzerland", () => {
    expect(EU_ZONE_ISOS).not.toContain("FR");
    expect(EU_ZONE_ISOS).toContain("DE");
    expect(EU_ZONE_ISOS).toContain("IT");
    expect(EU_ZONE_ISOS).toContain("ES");
    expect(EU_ZONE_ISOS).toContain("PL");
    expect(EU_ZONE_ISOS).not.toContain("GB");
    expect(EU_ZONE_ISOS).not.toContain("CH");
    expect(EU_MEMBER_ISOS).toContain("FR");
    expect(EU_ZONE_ISOS).toHaveLength(EU_MEMBER_ISOS.length - 1);
    expect(isEuZoneIso("FR")).toBe(false);
    expect(isEuMemberIso("FR")).toBe(true);
    expect(isEuZoneIso("DE")).toBe(true);
    expect(MARKET_FILL.dark.FR).not.toBe(EU_ZONE_BLUE);
    expect(MARKET_FILL.dark.EU).toBe(EU_ZONE_BLUE);
    expect(MARKET_FILL.dark.EU).toBe(EU_HOVER_BLUE);
    const r = parseInt(EU_ZONE_BLUE.slice(1, 3), 16);
    const b = parseInt(EU_ZONE_BLUE.slice(5, 7), 16);
    expect(b).toBeGreaterThan(r);
  });

  it("gives each consultable market its own fill, Australia in brand green", () => {
    const fills = Object.values(MARKET_FILL.dark);
    expect(new Set(fills).size).toBe(fills.length);
    expect(MARKET_FILL.dark.AU).toBe(BRAND_GREEN);
  });

  it("locks the full EU zone when the euro area is selected", () => {
    expect(marketIsos("EU")).toEqual([...EU_ZONE_ISOS]);
    expect(marketIsos("UK")).toEqual(["GB"]);
    expect(marketIsos("FR")).toEqual(["FR"]);
    expect(marketIsos(null)).toEqual([]);
  });
});

describe("consultableFillFor", () => {
  it("tints national markets and the EU zone without a France-recoloring hover", () => {
    const expr = consultableFillFor(true);
    expect(expr[0]).toBe("match");
    const asText = JSON.stringify(expr);
    expect(asText).not.toContain("euHover");
    expect(asText).toContain(MARKET_FILL.dark.FR);
    expect(asText).toContain(MARKET_FILL.dark.EU);
    expect(asText).toContain("DE");
    expect(asText).toContain("FR");
    expect(asText).toContain("PL");
  });

  it("uses the same unpainted fill as the Monitor globe", () => {
    const dark = consultableFillFor(true);
    const light = consultableFillFor(false);
    expect(dark[dark.length - 1]).toBe(MAP_THEME.dark.fillDefault);
    expect(light[light.length - 1]).toBe(MAP_THEME.light.fillDefault);
  });

  it("lowers opacity on painted countries only", () => {
    expect(FILL_OPACITY).toBeGreaterThan(0.2);
    expect(FILL_OPACITY).toBeLessThan(0.7);
    const expr = consultableFillOpacity();
    expect(expr[0]).toBe("match");
    expect(expr).toContain(FILL_OPACITY);
    expect(expr[expr.length - 1]).toBe(1);
    expect(paintedIsos()).toEqual(
      expect.arrayContaining(["US", "FR", "GB", "DE", "IT", "ES"])
    );
    expect(paintedIsos()).not.toContain("GF");
  });
});

describe("mainlandRing", () => {
  it("picks the largest-bbox ring, not the first one, from a MultiPolygon", () => {
    const alaska: Position[] = [
      [-170, 60],
      [-141, 60],
      [-141, 71],
      [-170, 71],
      [-170, 60],
    ];
    const mainland: Position[] = [
      [-124, 25],
      [-67, 25],
      [-67, 49],
      [-124, 49],
      [-124, 25],
    ];
    const ring = mainlandRing({
      type: "MultiPolygon",
      coordinates: [[alaska], [mainland]],
    });
    expect(ring).toEqual(mainland);
  });

  it("returns the whole ring for a single-polygon country", () => {
    const ring: Position[] = [
      [6, 46],
      [10, 46],
      [10, 48],
      [6, 48],
      [6, 46],
    ];
    expect(mainlandRing({ type: "Polygon", coordinates: [ring] })).toEqual(ring);
  });

  it("finds every consultable market's mainland in the real dataset", () => {
    for (const iso of ["US", "CA", "FR", "GB", "CH", "CN", "JP", "AU", "NZ"]) {
      const feature = featureByIso(countries, iso);
      const ring = mainlandRing(feature?.geometry ?? null);
      expect(ring, iso).not.toBeNull();
      expect(ring!.length, iso).toBeGreaterThan(2);
      const { west, south, east, north } = ringBounds(ring!);
      expect(east, iso).toBeGreaterThan(west);
      expect(north, iso).toBeGreaterThan(south);
    }
  });

  it("returns null for missing or empty geometry", () => {
    expect(mainlandRing(null)).toBeNull();
    expect(mainlandRing({ type: "MultiPolygon", coordinates: [] })).toBeNull();
  });
});

describe("French Guiana", () => {
  it("does not treat Guyane as a consultable market", () => {
    expect(CONSULTABLE_NATIONAL_ISOS).not.toContain("GF");
    expect(isoToMarket("GF")).toBeNull();
    expect(paintedIsos()).not.toContain("GF");
  });

  it("treats the South American ring as Guyane and keeps metro France + Corsica", () => {
    expect(
      isFrenchGuianaPolygon([
        [
          [-54, 2],
          [-51, 2],
          [-51, 5],
          [-54, 5],
          [-54, 2],
        ],
      ])
    ).toBe(true);
    expect(
      isFrenchGuianaPolygon([
        [
          [-4, 42],
          [8, 42],
          [8, 51],
          [-4, 51],
          [-4, 42],
        ],
      ])
    ).toBe(false);
  });

  it("splits Guyane off the 110m France feature", () => {
    const split = detachFrenchGuiana(countries);
    const fr = featureByIso(split, "FR");
    const gf = featureByIso(split, "GF");
    expect(fr).toBeTruthy();
    expect(gf).toBeTruthy();
    expect(fr!.geometry.type).toBe("MultiPolygon");
    const frPolys =
      fr!.geometry.type === "MultiPolygon" ? fr!.geometry.coordinates : [];
    expect(frPolys).toHaveLength(2);
    expect(frPolys.every(p => !isFrenchGuianaPolygon(p))).toBe(true);
    const gfPolys =
      gf!.geometry.type === "Polygon"
        ? [gf!.geometry.coordinates]
        : gf!.geometry.type === "MultiPolygon"
          ? gf!.geometry.coordinates
          : [];
    expect(gfPolys.length).toBeGreaterThan(0);
    expect(gfPolys.every(isFrenchGuianaPolygon)).toBe(true);
    expect(isoToMarket("GF")).toBeNull();
  });
});
