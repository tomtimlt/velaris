import { describe, expect, it } from "vitest";
import {
  crossed,
  describe as describeAlert,
  inCooldown,
  movedBy,
  pctChange,
  shouldFire,
  type Alert,
} from "./alerts";

function alert(over: Partial<Alert> = {}): Alert {
  return {
    id: "a1",
    assetKey: "EURUSD",
    kind: "price",
    direction: "above",
    threshold: 1.05,
    windowHours: 24,
    note: "",
    repeat: false,
    active: true,
    createdAt: "2026-08-26T00:00:00.000Z",
    lastTriggeredAt: null,
    lastPrice: null,
    ...over,
  };
}

describe("crossed", () => {
  it("fires when the level is breached from below", () => {
    expect(crossed(1.04, 1.06, "above", 1.05)).toBe(true);
  });

  it("stays silent while the price holds above the level", () => {
    expect(crossed(1.06, 1.07, "above", 1.05)).toBe(false);
  });

  it("fires when the level is breached from above", () => {
    expect(crossed(1.06, 1.04, "below", 1.05)).toBe(true);
  });

  it("treats touching the level as not yet crossed", () => {
    expect(crossed(1.04, 1.05, "above", 1.05)).toBe(false);
  });
});

describe("pctChange", () => {
  it("is signed", () => {
    expect(pctChange(100, 110)).toBeCloseTo(10);
    expect(pctChange(100, 90)).toBeCloseTo(-10);
  });

  it("returns 0 rather than dividing by zero", () => {
    expect(pctChange(0, 5)).toBe(0);
  });
});

describe("movedBy", () => {
  it("reads the threshold as a magnitude in both directions", () => {
    expect(movedBy(100, 103, "above", 2)).toBe(true);
    expect(movedBy(100, 97, "below", 2)).toBe(true);
    // A fall does not satisfy an "up 2%" alert.
    expect(movedBy(100, 97, "above", 2)).toBe(false);
  });
});

describe("inCooldown", () => {
  const now = Date.parse("2026-08-26T12:00:00.000Z");

  it("is false before the first trigger", () => {
    expect(inCooldown(alert(), now)).toBe(false);
  });

  it("holds for the length of the alert's own window", () => {
    const fresh = alert({ lastTriggeredAt: "2026-08-26T06:00:00.000Z", windowHours: 24 });
    expect(inCooldown(fresh, now)).toBe(true);

    const stale = alert({ lastTriggeredAt: "2026-08-24T06:00:00.000Z", windowHours: 24 });
    expect(inCooldown(stale, now)).toBe(false);
  });
});

describe("shouldFire", () => {
  const now = Date.parse("2026-08-26T12:00:00.000Z");

  it("ignores inactive alerts", () => {
    const a = alert({ active: false, lastPrice: 1.04 });
    expect(shouldFire(a, { current: 1.06, reference: 1.06 }, now)).toBe(false);
  });

  it("only arms on the first poll, never fires on it", () => {
    const a = alert({ lastPrice: null });
    expect(shouldFire(a, { current: 1.06, reference: 1.06 }, now)).toBe(false);
  });

  it("fires a price alert on a genuine crossing", () => {
    const a = alert({ lastPrice: 1.04 });
    expect(shouldFire(a, { current: 1.06, reference: 1.06 }, now)).toBe(true);
  });

  it("does not fire a price alert that was already through the level", () => {
    const a = alert({ lastPrice: 1.08 });
    expect(shouldFire(a, { current: 1.09, reference: 1.09 }, now)).toBe(false);
  });

  it("fires a percent alert on a qualifying move", () => {
    const a = alert({ kind: "percent", direction: "below", threshold: 2 });
    expect(shouldFire(a, { current: 97, reference: 100 }, now)).toBe(true);
  });

  it("suppresses a percent alert still in cooldown", () => {
    const a = alert({
      kind: "percent",
      direction: "below",
      threshold: 2,
      lastTriggeredAt: "2026-08-26T06:00:00.000Z",
    });
    expect(shouldFire(a, { current: 97, reference: 100 }, now)).toBe(false);
  });
});

describe("describe", () => {
  it("reads as the condition that was set", () => {
    expect(describeAlert(alert(), "EUR/USD")).toBe("EUR/USD above 1.05");
    expect(
      describeAlert(alert({ kind: "percent", direction: "below", threshold: 2 }), "Gold"),
    ).toBe("Gold -2% in 24h");
  });
});
