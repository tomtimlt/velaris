import { describe, expect, it } from "vitest";
import { mulberry32 } from "../backtest/random";
import { adfTest, mackinnonCrit, schwertMaxLag } from "./adf";
import { engleGranger } from "./cointegration";

/** Random walk: Δy is white noise, so the correct lag order is 0. */
function randomWalk(seed: number, n: number): number[] {
  const rng = mulberry32(seed);
  let y = 0;
  const xs: number[] = [];
  for (let i = 0; i < n; i++) {
    y += rng() * 2 - 1;
    xs.push(y);
  }
  return xs;
}

/** Random walk whose increments are themselves AR(1) — needs at least one lag. */
function walkWithAr1Increments(seed: number, n: number, phi: number): number[] {
  const rng = mulberry32(seed);
  let d = 0;
  let y = 0;
  const xs: number[] = [];
  for (let i = 0; i < n; i++) {
    d = phi * d + (rng() - 0.5);
    y += d;
    xs.push(y);
  }
  return xs;
}

function ar1(seed: number, n: number, phi: number): number[] {
  const rng = mulberry32(seed);
  let y = 0;
  const xs: number[] = [];
  for (let i = 0; i < n; i++) {
    y = phi * y + (rng() - 0.5);
    xs.push(y);
  }
  return xs;
}

describe("mackinnonCrit", () => {
  // CV = β∞ + β1/T + β2/T² + β3/T³ over the τ_c, N=1 rows. At T = 100:
  //  5%: −2.86154 − 2.8903/1e2 − 4.234/1e4 − 40.04/1e6  = −2.8909064…
  //  1%: −3.43035 − 6.5393/1e2 − 16.786/1e4 − 79.433/1e6 = −3.4975010…
  it("evaluates the response surface at T = 100", () => {
    expect(mackinnonCrit(100).p5).toBeCloseTo(-2.8909064, 6);
    expect(mackinnonCrit(100).p1).toBeCloseTo(-3.4975010, 6);
  });

  it("tends to the asymptotic intercepts as T grows", () => {
    const c = mackinnonCrit(1e9);
    expect(c.p1).toBeCloseTo(-3.43035, 6);
    expect(c.p5).toBeCloseTo(-2.86154, 6);
    expect(c.p10).toBeCloseTo(-2.56677, 6);
  });

  // A transposed row in TAU_C would break this and nothing else would notice.
  it("keeps the thresholds ordered at every sample size", () => {
    for (const n of [10, 50, 100, 250, 1000]) {
      const c = mackinnonCrit(n);
      expect(c.p1).toBeLessThan(c.p5);
      expect(c.p5).toBeLessThan(c.p10);
    }
  });
});

describe("adfTest", () => {
  it("does not reject a random walk and does reject white noise", () => {
    const rng = mulberry32(7);
    const rw: number[] = [];
    let y = 0;
    for (let i = 0; i < 500; i++) {
      y += rng() * 2 - 1;
      rw.push(y);
    }
    const wn = Array.from({ length: 500 }, () => rng() * 2 - 1);
    expect(adfTest(rw, 1).rejected.p5).toBe(false);
    expect(adfTest(wn, 1).rejected.p5).toBe(true);
  });

  // Δy_t = (φ−1)·y_{t−1} + ε, so β recovers φ−1. A sign or scale error in the
  // t-stat path would leave the booleans above intact but move this.
  it("recovers β = φ − 1 for an AR(1)", () => {
    expect(adfTest(ar1(11, 4000, 0.5)).beta).toBeCloseTo(-0.5, 1);
    expect(adfTest(ar1(12, 4000, 0.9)).beta).toBeCloseTo(-0.1, 1);
  });

  it("honours an explicit lag order", () => {
    expect(adfTest(randomWalk(3, 300), 1).lags).toBe(1);
    expect(adfTest(randomWalk(3, 300), 5).lags).toBe(5);
  });

  it("returns an unfittable result rather than throwing on a short series", () => {
    const r = adfTest([1, 2, 3], "auto");
    expect(r.nobs).toBe(0);
    expect(r.rejected.p5).toBe(false);
  });

  it("returns an unfittable result rather than throwing on a constant series", () => {
    const r = adfTest(new Array(200).fill(4), "auto");
    expect(r.rejected.p5).toBe(false);
  });
});

describe("adfTest lag selection", () => {
  it("stays inside the Schwert bound", () => {
    for (const n of [80, 250, 500]) {
      const r = adfTest(randomWalk(5, n), "auto");
      expect(r.lags).toBeGreaterThanOrEqual(0);
      expect(r.lags).toBeLessThanOrEqual(schwertMaxLag(n));
    }
  });

  it("picks lags when the increments are autocorrelated, and few when they are not", () => {
    expect(adfTest(walkWithAr1Increments(21, 600, 0.6), "auto").lags).toBeGreaterThan(0);
    expect(adfTest(randomWalk(22, 600), "auto").lags).toBeLessThanOrEqual(2);
  });

  it("respects maxLag", () => {
    const r = adfTest(walkWithAr1Increments(23, 600, 0.6), "auto", { maxLag: 2 });
    expect(r.lags).toBeLessThanOrEqual(2);
  });

  // The whole point of the change is to remove false rejections, never to add
  // them: a unit-root series must not become "stationary" under auto selection.
  it("does not turn a random walk into a rejection", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expect(adfTest(randomWalk(seed, 400), "auto").rejected.p5).toBe(false);
      expect(adfTest(walkWithAr1Increments(seed, 400, 0.5), "auto").rejected.p5).toBe(false);
    }
  });
});

describe("critical-value family", () => {
  it("N=2 is stricter than N=1 at every sample size", () => {
    for (const n of [50, 100, 250, 1000]) {
      expect(mackinnonCrit(n, 2).p5).toBeLessThan(mackinnonCrit(n, 1).p5);
      expect(mackinnonCrit(n, 2).p1).toBeLessThan(mackinnonCrit(n, 1).p1);
    }
  });

  it("tends to the published N=2 intercepts", () => {
    const c = mackinnonCrit(1e9, 2);
    expect(c.p1).toBeCloseTo(-3.89644, 6);
    expect(c.p5).toBeCloseTo(-3.33613, 6);
    expect(c.p10).toBeCloseTo(-3.04445, 6);
  });

  it("defaults to N=1 and reports which family it used", () => {
    expect(adfTest(randomWalk(9, 300)).nSeries).toBe(1);
    expect(adfTest(randomWalk(9, 300), "auto", { nSeries: 2 }).nSeries).toBe(2);
  });
});

describe("engleGranger empirical size", () => {
  // Independent random walks are never cointegrated, so rejections here are all
  // false. With the N=1 row this sat at ~13.5% against a nominal 5% — the bug
  // this test exists to prevent coming back.
  it("keeps spurious cointegration near the nominal 5%", () => {
    const TRIALS = 250;
    let rejected = 0;
    for (let t = 0; t < TRIALS; t++) {
      const y = randomWalk(t * 2 + 1, 250);
      const x = randomWalk(t * 2 + 2, 250);
      if (engleGranger(y, x, "auto", 4).adf.rejected.p5) rejected++;
    }
    expect(rejected / TRIALS).toBeLessThan(0.08);
  });

  it("still finds a genuinely cointegrated pair", () => {
    const rng = mulberry32(99);
    const x: number[] = [];
    const y: number[] = [];
    let lvl = 0;
    for (let i = 0; i < 400; i++) {
      lvl += rng() - 0.5;
      x.push(lvl);
      // y = 2x + stationary noise, so the residual is I(0) by construction.
      y.push(2 * lvl + (rng() - 0.5) * 0.3);
    }
    const eg = engleGranger(y, x, "auto", 4);
    expect(eg.beta).toBeCloseTo(2, 1);
    expect(eg.adf.rejected.p5).toBe(true);
  });
});
