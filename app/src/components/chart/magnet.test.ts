import { describe, expect, it } from "vitest";
import { nearestOhlc } from "./magnet";
import type { Bars } from "./types";

function bars(): Bars {
  return {
    dates: ["2026-01-01T10:00:00.000Z", "2026-01-01T11:00:00.000Z", "2026-01-01T12:00:00.000Z"],
    opens: [100, 102, 101],
    highs: [105, 106, 104],
    lows: [99, 101, 100],
    closes: [103, 104, 102],
    volumes: [1, 1, 1],
    candles: true,
    volume: true,
    tz: "UTC",
    priceHint: 2,
    source: "test",
  };
}

describe("nearestOhlc", () => {
  it("snaps to the closest bar by timestamp", () => {
    const b = bars();
    const target = Date.parse("2026-01-01T10:15:00.000Z");
    expect(nearestOhlc(b, target, 99.5)).toBe(100);
  });

  it("snaps y to the nearest of o/h/l/c", () => {
    const b = bars();
    const target = Date.parse("2026-01-01T11:00:00.000Z");
    expect(nearestOhlc(b, target, 105.4)).toBe(106);
    expect(nearestOhlc(b, target, 102.6)).toBe(102);
  });
});
