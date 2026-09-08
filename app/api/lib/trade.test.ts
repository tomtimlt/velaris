import { describe, expect, it } from "vitest";
import { formatUsd, iso3FromOec, keepMax, projectTrade, type DirectedFlow } from "./trade";

describe("iso3FromOec", () => {
  it("reads the ISO3 suffix of an OEC member id", () => {
    expect(iso3FromOec("nausa")).toBe("USA");
    expect(iso3FromOec("eudeu")).toBe("DEU");
    expect(iso3FromOec("aschn")).toBe("CHN");
    expect(iso3FromOec("xx")).toBeNull();
  });
});

describe("keepMax", () => {
  it("keeps the higher mirror and never invents a zero", () => {
    expect(keepMax(10, 12)).toBe(12);
    expect(keepMax(null, 8)).toBe(8);
    expect(keepMax(4, null)).toBe(4);
    expect(keepMax(null, null)).toBeNull();
  });
});

describe("formatUsd", () => {
  it("uses T / B / M rungs", () => {
    expect(formatUsd(1.23e12)).toBe("$1.23T");
    expect(formatUsd(436e9)).toBe("$436.0B");
    expect(formatUsd(12.4e6)).toBe("$12.4M");
  });
});

describe("projectTrade", () => {
  const flows: DirectedFlow[] = [
    { from: "CHN", to: "USA", value: 400e9, year: 2024 },
    { from: "USA", to: "CHN", value: 150e9, year: 2024 },
    { from: "DEU", to: "USA", value: 80e9, year: 2024 },
    { from: "NOR", to: "DEU", value: 40e9, year: 2024 },
    { from: "CHN", to: "DEU", value: 90e9, year: 2024 },
    { from: "CHN", to: "CHN", value: 1e9, year: 2024 },
  ];

  it("keeps the top corridors and drops self-trade", () => {
    const layer = projectTrade(flows, 3, 5);
    expect(layer.year).toBe(2024);
    expect(layer.corridors.map((c) => c.id)).toEqual(["CN->US", "US->CN", "CN->DE"]);
    expect(layer.corridors[0]?.reverseValue).toBe(150e9);
    expect(layer.corridors.every((c) => c.from !== c.to)).toBe(true);
  });

  it("ranks hover partners by bilateral volume", () => {
    const layer = projectTrade(flows, 10, 10);
    const de = layer.byCountry.DE;
    expect(de?.partners.some((p) => p.iso2 === "NO" && p.importValue === 40e9 && p.exportValue == null)).toBe(true);
    const cn = layer.byCountry.CN;
    expect(cn?.partners[0]?.iso2).toBe("US");
    expect(cn?.partners[0]?.exportValue).toBe(400e9);
    expect(cn?.partners[0]?.importValue).toBe(150e9);
  });

  it("keeps the higher of two declarations of the same directed flow", () => {
    const layer = projectTrade(
      [
        { from: "CHN", to: "USA", value: 100, year: 2023 },
        { from: "CHN", to: "USA", value: 140, year: 2024 },
      ],
      5,
      5,
    );
    expect(layer.corridors[0]?.value).toBe(140);
    expect(layer.corridors[0]?.year).toBe(2024);
  });
});
