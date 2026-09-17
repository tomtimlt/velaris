import { describe, expect, it } from "vitest";
import { barTimestamp, followLatest, visibleWindow } from "./barTime";

function calendarDay(ts: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ts);
}

describe("barTimestamp", () => {
  it("keeps a daily bar on its calendar day in New York and Paris", () => {
    const t = barTimestamp("2026-09-16");
    expect(calendarDay(t, "America/New_York")).toBe("2026-09-16");
    expect(calendarDay(t, "Europe/Paris")).toBe("2026-09-16");
  });

  it("parses intraday ISO timestamps as-is", () => {
    expect(barTimestamp("2026-09-16T10:15:00.000Z")).toBe(
      Date.parse("2026-09-16T10:15:00.000Z")
    );
  });

  it("Date.parse of a date-only string slips to the previous evening in New York", () => {
    const t = Date.parse("2026-09-16");
    expect(calendarDay(t, "America/New_York")).toBe("2026-09-15");
  });
});

describe("visibleWindow", () => {
  const ts = Array.from({ length: 300 }, (_, i) => i * 86_400_000);

  it("returns null when there are fewer than two bars", () => {
    expect(visibleWindow([])).toBeNull();
    expect(visibleWindow([0])).toBeNull();
  });

  it("opens on the last 220 bars with pad on the right", () => {
    const w = visibleWindow(ts);
    expect(w).not.toBeNull();
    expect(w!.min).toBe(ts[300 - 220]);
    expect(w!.max).toBeGreaterThan(ts[299]);
  });

  it("pads a short series instead of clipping it", () => {
    const short = [0, 1000, 2000];
    const w = visibleWindow(short);
    expect(w!.min).toBe(0);
    expect(w!.max).toBeGreaterThan(2000);
  });
});

describe("followLatest", () => {
  const ts = Array.from({ length: 40 }, (_, i) => i * 1000);

  it("shifts the window when the right edge is near the newest bar", () => {
    const last = ts[ts.length - 1];
    const next = followLatest(ts, { min: last - 5000, max: last + 500 });
    expect(next).not.toBeNull();
    expect(next!.max).toBe(last + 1000 * 8);
  });

  it("leaves a historical zoom alone", () => {
    expect(followLatest(ts, { min: 0, max: 4000 })).toBeNull();
  });
});
