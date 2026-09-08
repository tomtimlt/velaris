import { describe, expect, it } from "vitest";
import { expectedShortfall, historicalVar } from "./var";
import { maxSharpe, minVariance, riskParity } from "./optimise";
import { hrpWeights, singleLinkage } from "./cluster";
import { normalQuantile } from "../stats/distributions";

describe("VaR / ES", () => {
  it("expected shortfall is at least VaR (positive-loss convention)", () => {
    const r = [-0.02, 0.01, -0.04, 0.003, -0.01, 0.02, -0.08, 0.005, -0.015, 0.01, -0.03, 0.004];
    const v = historicalVar(r, 0.95);
    const es = expectedShortfall(r, 0.95);
    expect(es).toBeGreaterThanOrEqual(v - 1e-12);
  });
});

describe("allocators", () => {
  it("every allocator returns positive weights that sum to 1", () => {
    const cov = [
      [0.04, 0.01, 0.005],
      [0.01, 0.09, 0.02],
      [0.005, 0.02, 0.16],
    ];
    const mu = [0.08, 0.12, 0.1];
    for (const w of [minVariance(cov), maxSharpe(cov, mu), riskParity(cov), hrpWeights(cov)]) {
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
      expect(w.every((x) => x > 0)).toBe(true);
    }
  });

  it("minVariance on a diagonal covariance is inverse-variance", () => {
    const cov = [
      [0.04, 0, 0],
      [0, 0.09, 0],
      [0, 0, 0.16],
    ];
    const iv = [1 / 0.04, 1 / 0.09, 1 / 0.16];
    const s = iv.reduce((a, b) => a + b, 0);
    const want = iv.map((v) => v / s);
    const w = minVariance(cov);
    for (let i = 0; i < 3; i++) expect(w[i]).toBeCloseTo(want[i], 8);
  });

  it("riskParity on an equicorrelated matrix is equal-weight", () => {
    const n = 4;
    const rho = 0.3;
    const cov = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 1 : rho)),
    );
    const w = riskParity(cov);
    for (const wi of w) expect(wi).toBeCloseTo(1 / n, 6);
  });
});

describe("singleLinkage", () => {
  it("merges three tight clusters before joining them", () => {
    const n = 6;
    const dist = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => {
        if (i === j) return 0;
        const ci = Math.floor(i / 2);
        const cj = Math.floor(j / 2);
        return ci === cj ? 0.1 : 1;
      }),
    );
    const first = singleLinkage(dist)
      .slice(0, 3)
      .map((m) => [m.a, m.b].sort((a, b) => a - b).join("-"))
      .sort();
    expect(first).toEqual(["0-1", "2-3", "4-5"]);
  });
});

describe("normalQuantile", () => {
  it("normalQuantile(0.975) ≈ 1.959964", () => {
    expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 4);
  });
});
