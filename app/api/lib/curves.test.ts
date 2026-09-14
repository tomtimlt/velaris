import { describe, expect, it } from "vitest";
import {
  curveImpliedOdds,
  interpolateTwoPointCurve,
  parseTreasuryYieldXml,
  parseTreasuryYieldXmlOn,
  type CurvePoint,
} from "./curves";

/** A normally upward-sloping curve, of the shape FRED serves for the RBA. */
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

const TREASURY_XML = `<?xml version="1.0"?>
<feed xmlns:d="http://schemas.microsoft.com/ado/2007/08/dataservices" xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata">
<entry><content><m:properties>
<d:NEW_DATE m:type="Edm.DateTime">2026-09-01T00:00:00</d:NEW_DATE>
<d:BC_1MONTH m:type="Edm.Double">3.70</d:BC_1MONTH>
<d:BC_3MONTH m:type="Edm.Double">3.71</d:BC_3MONTH>
<d:BC_6MONTH m:type="Edm.Double">3.72</d:BC_6MONTH>
<d:BC_1YEAR m:type="Edm.Double">3.73</d:BC_1YEAR>
<d:BC_10YEAR m:type="Edm.Double">4.00</d:BC_10YEAR>
<d:BC_30YEAR m:type="Edm.Double">4.50</d:BC_30YEAR>
</m:properties></content></entry>
<entry><content><m:properties>
<d:NEW_DATE m:type="Edm.DateTime">2026-09-11T00:00:00</d:NEW_DATE>
<d:BC_1MONTH m:type="Edm.Double">3.85</d:BC_1MONTH>
<d:BC_3MONTH m:type="Edm.Double">3.92</d:BC_3MONTH>
<d:BC_6MONTH m:null="true" />
<d:BC_1YEAR m:type="Edm.Double">4.18</d:BC_1YEAR>
<d:BC_2YEAR m:type="Edm.Double">4.39</d:BC_2YEAR>
<d:BC_10YEAR m:type="Edm.Double">4.48</d:BC_10YEAR>
<d:BC_30YEAR m:type="Edm.Double">4.90</d:BC_30YEAR>
</m:properties></content></entry>
</feed>`;

describe("parseTreasuryYieldXml", () => {
  it("keeps the latest date and skips null tenors", () => {
    const points = parseTreasuryYieldXml(TREASURY_XML);
    expect(points.find((p) => p.label === "1M")?.yield).toBe(3.85);
    expect(points.find((p) => p.label === "10Y")?.yield).toBe(4.48);
    expect(points.find((p) => p.label === "6M")).toBeUndefined();
    expect(points.length).toBeGreaterThanOrEqual(3);
  });

  it("rejects a feed with no usable curve", () => {
    expect(() => parseTreasuryYieldXml("<feed></feed>")).toThrow("Treasury: US curve unavailable");
  });

  it("can rewind to an earlier session", () => {
    const points = parseTreasuryYieldXmlOn(TREASURY_XML, "2026-09-01");
    expect(points.find((p) => p.label === "1M")?.yield).toBe(3.7);
  });
});

describe("interpolateTwoPointCurve", () => {
  it("anchors the 3M and 10Y points and interpolates in between", () => {
    const pts = interpolateTwoPointCurve(4.46, 4.831);
    expect(pts[0]).toEqual({ tenor: 0.25, label: "3M", yield: 4.46 });
    expect(pts[pts.length - 1]).toEqual({ tenor: 10, label: "10Y", yield: 4.831 });
    expect(pts.find((p) => p.label === "2Y")?.yield).toBeGreaterThan(4.46);
    expect(pts.find((p) => p.label === "2Y")?.yield).toBeLessThan(4.831);
  });
});
