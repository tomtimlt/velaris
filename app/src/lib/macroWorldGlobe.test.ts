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
  MARKET_HOVER_LINE,
  MARKET_IDS,
  MARKETS,
  PLANISPHERE_BOUNDS,
  consultableFillFor,
  consultableFillOpacity,
  detachFrenchGuiana,
  euHoverLineFor,
  featureByIso,
  hoverLineFor,
  isConsultableIso,
  isEuMemberIso,
  isEuZoneIso,
  isFrenchGuianaPolygon,
  isoToMarket,
  marketFill,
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

  it("reads each fill off the flag, Australia in brand green", () => {
    const fill = MARKET_FILL.dark;
    const rgb = (hex: string) =>
      [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const isBlue = (hex: string) => {
      const [r, , b] = rgb(hex);
      return b > r + 60;
    };
    const isRed = (hex: string) => {
      const [r, g, b] = rgb(hex);
      return r > 180 && g < 80 && b < 80;
    };
    const isWhite = (hex: string) => rgb(hex).every(c => c > 230);
    const lum = (hex: string) => rgb(hex).reduce((a, c) => a + c, 0);

    expect(isBlue(fill.FR) && isBlue(fill.EU) && isBlue(fill.US)).toBe(true);
    expect(lum(fill.FR)).toBeLessThan(lum(fill.US));
    expect(lum(fill.US)).toBeLessThan(lum(fill.EU));
    expect(isWhite(fill.CA) && isWhite(fill.JP)).toBe(true);
    expect(isRed(fill.CN) && isRed(fill.CH)).toBe(true);
    expect(fill.AU).toBe(BRAND_GREEN);
  });

  it("outlines each market on hover in its flag's second colour", () => {
    const edge = MARKET_HOVER_LINE.dark;
    expect(edge.FR).toBe(edge.CA);
    expect(edge.FR).toBe(edge.JP);
    expect(edge.EU).toBe(edge.CN);
    expect(edge.CH).toBe("#FFFFFF");
    expect(euHoverLineFor(true)).toBe(edge.EU);

    const expr = hoverLineFor(true) as unknown[];
    expect(expr.slice(0, 2)).toEqual(["match", ["get", "iso2"]]);
    const at = (iso: string) => expr[expr.indexOf(iso) + 1];
    expect(at("FR")).toBe(edge.FR);
    expect(at("US")).toBe(edge.US);
    expect(at("CN")).toBe(edge.CN);
    expect(at("CH")).toBe(edge.CH);
    expect(expr).not.toContain("GB");
    expect(expr[expr.length - 1]).toBe(BRAND_GREEN);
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

  it("washes painted countries in translucent colour, keeps other land opaque", () => {
    expect(FILL_OPACITY).toBeGreaterThan(0);
    expect(FILL_OPACITY).toBeLessThan(1);
    const expr = consultableFillOpacity();
    expect(expr).toEqual(["match", ["get", "iso2"], paintedIsos(), FILL_OPACITY, 1]);
    expect(paintedIsos()).toEqual(
      expect.arrayContaining(["US", "FR", "GB", "DE", "IT", "ES"])
    );
    expect(paintedIsos()).not.toContain("GF");
  });

  it("exposes each market's map colour for the card swatch", () => {
    for (const id of MARKET_IDS) {
      expect(marketFill(id, true), id).toBe(
        MARKET_FILL.dark[id as keyof typeof MARKET_FILL.dark]
      );
      expect(marketFill(id, false), id).toBe(
        MARKET_FILL.light[id as keyof typeof MARKET_FILL.light]
      );
    }
    expect(marketFill("GF", true)).toBeUndefined();
  });
});

describe("no flag rasters on the planisphere", () => {
  it("paints markets with fills only — no image sources or flag assets", () => {
    const globe = readFileSync(
      path.resolve(
        import.meta.dirname,
        "../components/macro/primitives/MacroWorldGlobe.tsx"
      ),
      "utf8"
    );
    expect(globe).not.toContain('type: "image"');
    expect(globe).not.toContain("regionFlagSrc");
    expect(globe).not.toContain("flagOverlay");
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
