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
  FLAG_FILES,
  MARKET_FILL,
  MARKET_IDS,
  MARKETS,
  PLANISPHERE_BOUNDS,
  consultableFillFor,
  consultableFillOpacity,
  detachFrenchGuiana,
  featureByIso,
  flagCodeForIso,
  flagUrl,
  isConsultableIso,
  isContiguousUsPolygon,
  isEuMemberIso,
  isEuZoneIso,
  isFrenchGuianaPolygon,
  isoToMarket,
  marketIsos,
  markerFor,
  paintedIsos,
} from "./macroWorldGlobe";
import type { FeatureCollection } from "geojson";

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

describe("flags and French Guiana", () => {
  it("points at the on-disk flag files without inventing new names", () => {
    expect(flagUrl("US")).toBe("/geo/flags/usa.png");
    expect(flagUrl("FR")).toBe("/geo/flags/france.png");
    expect(flagUrl("EU")).toBe("/geo/flags/eu.png");
    expect(flagUrl("GB")).toBe("/geo/flags/uk.png");
    expect(flagUrl("NZ")).toBe("/geo/flags/new-zealand.png");
    expect(Object.keys(FLAG_FILES).sort()).toEqual(
      ["AU", "CA", "CH", "CN", "EU", "FR", "GB", "JP", "NZ", "US"].sort()
    );
    expect(flagCodeForIso("FR")).toBe("FR");
    expect(flagCodeForIso("DE")).toBe("EU");
    expect(flagCodeForIso("GB")).toBe("GB");
    expect(flagCodeForIso("GF")).toBeNull();
    expect(CONSULTABLE_NATIONAL_ISOS).not.toContain("GF");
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
    expect(
      isContiguousUsPolygon([
        [
          [-124, 25],
          [-67, 25],
          [-67, 49],
          [-124, 49],
          [-124, 25],
        ],
      ])
    ).toBe(true);
    expect(
      isContiguousUsPolygon([
        [
          [-160, 55],
          [-140, 55],
          [-140, 70],
          [-160, 70],
          [-160, 55],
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

describe("flag placements", () => {
  it("clips the EU silhouette to zone members and keeps France on its own PNG", async () => {
    const { placementsFromCountries, placementClipBBox, placementDestBBox } =
      await import("./macroWorldFlags");
    const split = detachFrenchGuiana(countries);
    const places = placementsFromCountries(split);
    const byCode = Object.fromEntries(places.map(p => [p.code, p]));
    expect(byCode.EU).toBeTruthy();
    expect(byCode.FR).toBeTruthy();
    expect(byCode.US).toBeTruthy();
    expect(byCode.GB).toBeTruthy();
    expect(byCode.CH).toBeTruthy();
    expect(byCode.EU.clip.length).toBeGreaterThan(10);
    expect(byCode.EU.clip.some(p => p.iso === "DE")).toBe(true);
    expect(byCode.EU.clip.some(p => p.iso === "FR")).toBe(false);
    expect(byCode.EU.dest.some(p => p.iso === "FR")).toBe(true);
    expect(byCode.EU.dest.some(p => p.iso === "NO")).toBe(true);
    expect(byCode.EU.dest.some(p => p.iso === "GB")).toBe(true);
    expect(byCode.EU.clip.some(p => p.iso === "GB")).toBe(false);
    const frBox = placementClipBBox(byCode.FR);
    expect(frBox).not.toBeNull();
    expect(frBox![0]).toBeGreaterThan(-10);
    expect(frBox![2]).toBeLessThan(12);
    expect(frBox![1]).toBeGreaterThan(40);
    const caDest = placementDestBBox(byCode.CA);
    expect(caDest).not.toBeNull();
    expect(caDest![0]).toBeLessThan(-130);
    expect(caDest![3]).toBeGreaterThan(80);
    expect(byCode.CA.dest[0].polygons.length).toBeGreaterThan(5);
    expect(byCode.GB.dest.some(p => p.iso === "IE")).toBe(true);
    expect(byCode.GB.clip.some(p => p.iso === "IE")).toBe(false);
    const gbDest = placementDestBBox(byCode.GB);
    expect(gbDest).not.toBeNull();
    expect(gbDest![0]).toBeLessThan(-12);
  });
});

describe("coverRect and lat strips", () => {
  it("covers a wide dest by overflowing height, centered", async () => {
    const { coverRect } = await import("./macroWorldFlags");
    const r = coverRect({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 0, w: 20, h: 10 });
    expect(r.w).toBe(20);
    expect(r.h).toBe(20);
    expect(r.x).toBe(0);
    expect(r.y).toBe(-5);
  });

  it("covers a tall dest by overflowing width, centered", async () => {
    const { coverRect } = await import("./macroWorldFlags");
    const r = coverRect({ x: 0, y: 0, w: 10, h: 10 }, { x: 2, y: 4, w: 10, h: 20 });
    expect(r.w).toBe(20);
    expect(r.h).toBe(20);
    expect(r.x).toBe(-3);
    expect(r.y).toBe(4);
  });

  it("maps strip 0 to the north edge and the last strip to the south", async () => {
    const { stripLatRange, FLAG_GEO_STRIPS } = await import("./macroWorldFlags");
    const [n0, n1] = stripLatRange(70, 40, 0);
    expect(n0).toBe(70);
    expect(n1).toBeCloseTo(70 - 30 / FLAG_GEO_STRIPS);
    const [s0, s1] = stripLatRange(70, 40, FLAG_GEO_STRIPS - 1);
    expect(s1).toBe(40);
    expect(s0).toBeCloseTo(40 + 30 / FLAG_GEO_STRIPS);
    const mid = Math.floor(FLAG_GEO_STRIPS / 2);
    const [m0] = stripLatRange(70, 40, mid);
    expect(m0).toBeCloseTo(55, 0);
  });
});
