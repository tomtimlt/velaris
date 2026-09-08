import { describe, expect, it } from "vitest";
import {
  backboneEdges,
  bandFor,
  invertMatrix,
  partialCorrelations,
  percentileOf,
} from "./microstructure";

describe("bandFor", () => {
  it("maps percentile edges onto the five regime bands", () => {
    expect(bandFor(0)).toBe("compressed");
    expect(bandFor(19)).toBe("compressed");
    expect(bandFor(20)).toBe("low");
    expect(bandFor(34)).toBe("low");
    expect(bandFor(35)).toBe("normal");
    expect(bandFor(65)).toBe("normal");
    expect(bandFor(66)).toBe("elevated");
    expect(bandFor(85)).toBe("elevated");
    expect(bandFor(86)).toBe("stretched");
    expect(bandFor(100)).toBe("stretched");
  });
});

describe("percentileOf", () => {
  const sorted = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  it("ranks the running max at 100", () => {
    expect(percentileOf(sorted, 11)).toBe(100);
  });

  it("ranks a new low at 0", () => {
    expect(percentileOf(sorted, 0)).toBe(0);
  });

  it("counts values at or below the observation", () => {
    expect(percentileOf(sorted, 5)).toBe(50);
  });

  it("handles an empty history", () => {
    expect(percentileOf([], 42)).toBe(50);
  });
});

describe("invertMatrix", () => {
  it("inverts a 2x2", () => {
    const inv = invertMatrix([
      [4, 7],
      [2, 6],
    ]);
    expect(inv).not.toBeNull();
    expect(inv![0][0]).toBeCloseTo(0.6);
    expect(inv![0][1]).toBeCloseTo(-0.7);
    expect(inv![1][0]).toBeCloseTo(-0.2);
    expect(inv![1][1]).toBeCloseTo(0.4);
  });

  it("returns null for a singular matrix", () => {
    expect(
      invertMatrix([
        [1, 2],
        [2, 4],
      ]),
    ).toBeNull();
  });

  it("round-trips: A · A⁻¹ = I", () => {
    const a = [
      [2, 0.5, 0.1],
      [0.5, 3, 0.2],
      [0.1, 0.2, 1.5],
    ];
    const inv = invertMatrix(a)!;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        let acc = 0;
        for (let k = 0; k < 3; k++) acc += a[i][k] * inv[k][j];
        expect(acc).toBeCloseTo(i === j ? 1 : 0, 8);
      }
    }
  });
});

describe("partialCorrelations", () => {
  it("removes a shared factor: twins only linked through it drop to ~0", () => {
    // A and B both = 0.8·M + noise; C is the market factor proxy M.
    // Pearson(A,B) is high, but partial(A,B | C) should collapse.
    const corr = [
      [1, 0.64, 0.8],
      [0.64, 1, 0.8],
      [0.8, 0.8, 1],
    ];
    const partial = partialCorrelations(corr, 0)!;
    expect(partial[0][1]).toBeCloseTo(0, 1);
    expect(partial[0][2]).toBeGreaterThan(0.3);
  });

  it("keeps a direct link the factor does not explain", () => {
    // D = 0.9·E + idiosyncratic, independent of the market factor.
    const corr = [
      [1, 0.5, 0.1, 0.1],
      [0.5, 1, 0.1, 0.1],
      [0.1, 0.1, 1, 0.9],
      [0.1, 0.1, 0.9, 1],
    ];
    const partial = partialCorrelations(corr)!;
    expect(partial[2][3]).toBeGreaterThan(0.85);
  });

  it("survives a near-singular matrix thanks to the ridge", () => {
    const corr = [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ];
    expect(partialCorrelations(corr)).not.toBeNull();
  });
});

describe("backboneEdges", () => {
  it("spans each connected component once (n-1 edges for a tree)", () => {
    const keep = backboneEdges(4, [
      { i: 0, j: 1, w: 0.9 },
      { i: 1, j: 2, w: 0.5 },
      { i: 0, j: 2, w: 0.4 },
      { i: 2, j: 3, w: 0.8 },
    ]);
    expect(keep.size).toBe(3);
    expect(keep.has("0:1")).toBe(true);
    expect(keep.has("2:3")).toBe(true);
    // The weakest edge closing the triangle is the one dropped.
    expect(keep.has("0:2")).toBe(false);
  });

  it("prefers stronger edges when breaking ties into cycles", () => {
    const keep = backboneEdges(3, [
      { i: 0, j: 1, w: 0.3 },
      { i: 1, j: 2, w: 0.9 },
      { i: 0, j: 2, w: 0.6 },
    ]);
    expect(keep.has("1:2")).toBe(true);
    expect(keep.has("0:2")).toBe(true);
    expect(keep.size).toBe(2);
  });
});
