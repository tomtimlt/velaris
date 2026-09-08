import { describe, expect, it } from "vitest";
import { bandOf, depthClassOf, projectQuake } from "./quakes";

describe("bandOf", () => {
  it("splits magnitude at 5 / 6 / 7", () => {
    expect(bandOf(4.4)).toBe("LIGHT");
    expect(bandOf(5.0)).toBe("MODERATE");
    expect(bandOf(6.2)).toBe("STRONG");
    expect(bandOf(7.1)).toBe("MAJOR");
  });
});

describe("depthClassOf", () => {
  it("splits depth at 30 / 70 / 300 km", () => {
    expect(depthClassOf(12)).toBe("SHALLOW");
    expect(depthClassOf(45)).toBe("INTERMEDIATE");
    expect(depthClassOf(180)).toBe("DEEP");
    expect(depthClassOf(410)).toBe("VERY DEEP");
  });
});

describe("projectQuake", () => {
  it("reads USGS feature geometry", () => {
    const q = projectQuake({
      id: "us7000",
      properties: { mag: 6.4, place: "Off the east coast of Honshu, Japan", time: 1_700_000_000_000, url: "https://example" },
      geometry: { coordinates: [142.1, 37.5, 22] },
    });
    expect(q?.band).toBe("STRONG");
    expect(q?.depthClass).toBe("SHALLOW");
    expect(q?.lon).toBe(142.1);
    expect(q?.place).toContain("Honshu");
  });

  it("drops features without a magnitude", () => {
    expect(projectQuake({ geometry: { coordinates: [0, 0, 10] } })).toBeNull();
  });
});
