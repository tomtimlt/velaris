import { describe, expect, it } from "vitest";
import { MAP_THEME } from "@/components/monitor/layers/layerStyles";
import { BRAND_GREEN } from "@/lib/brandColors";
import {
  EU_HOVER_BLUE,
  EU_MEMBER_ISOS,
  EU_ZONE_ISOS,
  MARKET_FILL,
  MARKET_IDS,
  consultableFillFor,
  isConsultableIso,
  isEuMemberIso,
  isEuZoneIso,
  isoToMarket,
  marketIsos,
  markerFor,
} from "./macroWorldGlobe";

describe("Macro World consultable countries", () => {
  it("keeps the ten world-router markets, with Europe anchored in the east", () => {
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
    expect(eu!.lon).toBeGreaterThan(18);
    expect(eu!.lat).toBeGreaterThan(44);
    expect(eu!.lat).toBeLessThan(56);
  });

  it("maps ISO2 to markets: UK is GB, EU is eastern Europe, France stays France", () => {
    expect(isoToMarket("US")).toBe("US");
    expect(isoToMarket("GB")).toBe("UK");
    expect(isoToMarket("FR")).toBe("FR");
    expect(isoToMarket("CH")).toBe("CH");
    expect(isoToMarket("PL")).toBe("EU");
    expect(isoToMarket("HU")).toBe("EU");
    expect(isoToMarket("RO")).toBe("EU");
    expect(isoToMarket("LT")).toBe("EU");
  });

  it("does not treat western EU peers as clickable", () => {
    expect(isoToMarket("DE")).toBeNull();
    expect(isoToMarket("IT")).toBeNull();
    expect(isoToMarket("ES")).toBeNull();
    expect(isoToMarket("NL")).toBeNull();
    expect(isoToMarket("AT")).toBeNull();
    expect(isConsultableIso("DE")).toBe(false);
    expect(isConsultableIso("FR")).toBe(true);
    expect(isConsultableIso("PL")).toBe(true);
  });

  it("paints every EU member on eastern-zone hover, then France can revert", () => {
    expect(EU_ZONE_ISOS).not.toContain("FR");
    expect(EU_ZONE_ISOS).not.toContain("DE");
    expect(EU_ZONE_ISOS).not.toContain("GB");
    expect(EU_MEMBER_ISOS).toContain("FR");
    expect(EU_MEMBER_ISOS).toContain("DE");
    expect(EU_MEMBER_ISOS).toContain("PL");
    expect(EU_MEMBER_ISOS).not.toContain("GB");
    expect(EU_MEMBER_ISOS).not.toContain("CH");
    for (const iso of EU_ZONE_ISOS) {
      expect(isEuZoneIso(iso)).toBe(true);
      expect(isEuMemberIso(iso)).toBe(true);
    }
    expect(isEuZoneIso("FR")).toBe(false);
    expect(isEuMemberIso("FR")).toBe(true);
    expect(MARKET_FILL.dark.FR).not.toBe(EU_HOVER_BLUE);
    expect(MARKET_FILL.dark.EU).not.toBe(EU_HOVER_BLUE);
  });

  it("gives each consultable market its own fill, Australia in brand green", () => {
    const fills = Object.values(MARKET_FILL.dark);
    expect(new Set(fills).size).toBe(fills.length);
    expect(MARKET_FILL.dark.AU).toBe(BRAND_GREEN);
    expect(EU_HOVER_BLUE.toLowerCase()).toMatch(/^#[0-9a-f]{6}$/);
    // Hover blue must read as blue, not France's terracotta or the EU violet.
    const r = parseInt(EU_HOVER_BLUE.slice(1, 3), 16);
    const b = parseInt(EU_HOVER_BLUE.slice(5, 7), 16);
    expect(b).toBeGreaterThan(r);
  });

  it("locks the eastern zone when the euro area is selected", () => {
    expect(marketIsos("EU")).toEqual([...EU_ZONE_ISOS]);
    expect(marketIsos("UK")).toEqual(["GB"]);
    expect(marketIsos("FR")).toEqual(["FR"]);
    expect(marketIsos(null)).toEqual([]);
  });
});

describe("consultableFillFor", () => {
  it("applies EU hover blue before any country fill, including France", () => {
    const expr = consultableFillFor(true);
    expect(expr[0]).toBe("case");
    expect(expr[1]).toEqual(["boolean", ["feature-state", "euHover"], false]);
    expect(expr[2]).toBe(EU_HOVER_BLUE);
    const match = expr[3] as unknown[];
    expect(match[0]).toBe("match");
    const asText = JSON.stringify(expr);
    expect(asText).toContain(MARKET_FILL.dark.FR);
    expect(asText).toContain(MARKET_FILL.dark.EU);
    expect(asText).toContain("PL");
    expect(asText).toContain("FR");
  });

  it("uses the same unpainted fill as the Monitor globe", () => {
    const dark = consultableFillFor(true);
    const light = consultableFillFor(false);
    const darkMatch = dark[3] as unknown[];
    const lightMatch = light[3] as unknown[];
    expect(darkMatch[darkMatch.length - 1]).toBe(MAP_THEME.dark.fillDefault);
    expect(lightMatch[lightMatch.length - 1]).toBe(MAP_THEME.light.fillDefault);
  });
});
