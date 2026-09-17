import { describe, expect, it } from "vitest";
import { markerPercent, ratingOf, zoneOf } from "./fearZone";

describe("ratingOf", () => {
  it("keeps a CNN rating as-is", () => {
    expect(ratingOf(80, "extreme greed")).toBe("extreme greed");
    expect(ratingOf(10, "Extreme Fear")).toBe("extreme fear");
  });

  it("normalizes underscores", () => {
    expect(ratingOf(40, "extreme_fear")).toBe("extreme fear");
  });

  it("falls back to score buckets when the rating is unknown", () => {
    expect(ratingOf(0)).toBe("extreme fear");
    expect(ratingOf(24)).toBe("extreme fear");
    expect(ratingOf(25)).toBe("fear");
    expect(ratingOf(44)).toBe("fear");
    expect(ratingOf(50)).toBe("neutral");
    expect(ratingOf(56)).toBe("greed");
    expect(ratingOf(75)).toBe("greed");
    expect(ratingOf(76)).toBe("extreme greed");
    expect(ratingOf(100, "unknown")).toBe("extreme greed");
  });
});

describe("zoneOf", () => {
  it("maps fear to down, greed to up, neutral to primary", () => {
    expect(zoneOf(20).color).toBe("text-down");
    expect(zoneOf(20).label).toBe("EXTREME FEAR");
    expect(zoneOf(70).color).toBe("text-up");
    expect(zoneOf(50).color).toBe("text-text-primary");
    expect(zoneOf(50).label).toBe("NEUTRAL");
  });
});

describe("markerPercent", () => {
  it("clamps the CNN score onto the 0–100 track", () => {
    expect(markerPercent(-4)).toBe(0);
    expect(markerPercent(33.4)).toBe(33.4);
    expect(markerPercent(140)).toBe(100);
  });
});
