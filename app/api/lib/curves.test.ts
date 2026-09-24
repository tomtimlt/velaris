import { describe, expect, it } from "vitest";
import { curveImpliedOdds, impliedPathOn, snapshotOn, valueOn, type CurvePoint } from "./curves";
import type { RatesHistory } from "./rateSources";

/** A normally upward-sloping curve, of the shape the RBA tables give. */
const CURVE: CurvePoint[] = [
  { tenor: 0.25, label: "3M", yield: 4.46 },
  { tenor: 1, label: "1Y", yield: 4.599 },
  { tenor: 2, label: "2Y", yield: 4.669 },
  { tenor: 5, label: "5Y", yield: 4.761 },
  { tenor: 10, label: "10Y", yield: 4.831 },
];

const NOW = Date.parse("2026-08-27T00:00:00Z");
const POLICY = 4.35;

describe("curveImpliedOdds", () => {
  it("prices a meeting off the curve level against the policy rate", () => {
    // 29 Sept is inside the 3M tenor, so 4.46 - 4.35 = 11bp.
    const [next] = curveImpliedOdds(CURVE, POLICY, ["2026-09-29"], NOW);
    expect(next.expectedBps).toBeCloseTo(11);
    expect(next.hike).toBeCloseTo(44);
    expect(next.hold).toBeCloseTo(56);
    expect(next.baseCase).toBe("HOLD");
  });

  it("caps a move at one full step", () => {
    // Past the front of the strip the whole term premium lands on one
    // decision, which saturates the probability.
    const [far] = curveImpliedOdds(CURVE, POLICY, ["2027-08-10"], NOW);
    expect(far.expectedBps).toBeGreaterThan(24);
    expect(far.hike).toBeLessThanOrEqual(100);
    expect(far.hold + far.hike + far.cut).toBeCloseTo(100);
  });

  it("snaps meetings inside the same tenor to the same reading", () => {
    const out = curveImpliedOdds(CURVE, POLICY, ["2026-09-29", "2026-11-03"], NOW);
    expect(out[0].expectedBps).toBeCloseTo(out[1].expectedBps);
  });

  it("prices cuts when the curve sits below the policy rate", () => {
    const inverted: CurvePoint[] = [
      { tenor: 0.25, label: "3M", yield: 4.1 },
      { tenor: 1, label: "1Y", yield: 3.9 },
    ];
    const [o] = curveImpliedOdds(inverted, POLICY, ["2026-09-29"], NOW);
    expect(o.expectedBps).toBeLessThan(0);
    expect(o.cut).toBeGreaterThan(0);
    expect(o.hike).toBe(0);
  });

  it("keeps the three outcomes summing to 100", () => {
    const out = curveImpliedOdds(CURVE, POLICY, ["2026-09-29", "2026-12-08", "2027-05-04"], NOW);
    for (const o of out) {
      expect(o.hold + o.hike + o.cut).toBeCloseTo(100);
    }
  });
});

const HISTORY: RatesHistory = {
  policy: [
    { date: "2026-08-20", value: 4.1 },
    { date: "2026-09-01", value: 4.35 },
  ],
  tenors: [
    {
      tenor: 0.25,
      label: "3M",
      obs: [
        { date: "2026-08-20", value: 4.2 },
        { date: "2026-09-10", value: 4.46 },
      ],
    },
    { tenor: 1, label: "1Y", obs: [{ date: "2026-09-10", value: 4.6 }] },
    { tenor: 2, label: "2Y", obs: [{ date: "2026-09-03", value: 4.67 }] },
    // A series that stopped updating long ago.
    { tenor: 10, label: "10Y", obs: [{ date: "2026-05-01", value: 4.9 }] },
  ],
  curveSource: "test",
};

describe("valueOn", () => {
  it("returns the last observation on or before the day", () => {
    expect(valueOn(HISTORY.policy, "2026-08-31")?.value).toBe(4.1);
    expect(valueOn(HISTORY.policy, "2026-09-01")?.value).toBe(4.35);
  });

  it("ignores observations after the day and ones gone stale", () => {
    expect(valueOn(HISTORY.policy, "2026-08-19")).toBeNull();
    expect(valueOn(HISTORY.tenors[3].obs, "2026-09-10")).toBeNull();
  });
});

describe("snapshotOn", () => {
  it("rebuilds the curve a bank had on a given day", () => {
    const snap = snapshotOn(HISTORY, "2026-09-12");
    expect(snap.policyRate).toBe(4.35);
    expect(snap.curve.map((p) => p.label)).toEqual(["3M", "1Y", "2Y"]);
    expect(snap.curveAsOf).toBe("2026-09-10");
  });

  it("uses older values when rewound", () => {
    const snap = snapshotOn(HISTORY, "2026-08-25");
    expect(snap.policyRate).toBe(4.1);
    expect(snap.curve).toEqual([{ tenor: 0.25, label: "3M", yield: 4.2 }]);
  });
});

describe("impliedPathOn", () => {
  it("prices the meetings still ahead of that day", () => {
    const path = impliedPathOn(HISTORY, "RBA", "2026-09-12");
    expect(path?.[0].date).toBe("2026-09-29");
    expect(path?.[0].rate).toBeGreaterThan(4.35);
  });

  it("gives up when the day's curve is too thin", () => {
    expect(impliedPathOn(HISTORY, "RBA", "2026-08-25")).toBeNull();
  });
});
