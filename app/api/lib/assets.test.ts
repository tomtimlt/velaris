import { describe, expect, it } from "vitest";
import { ASSETS, boardAssets } from "./assets";

const PANELS = [
  "forex",
  "equities",
  "commodities",
  "crypto",
  "companies",
] as const;

describe("boardAssets", () => {
  it("covers every catalogue asset exactly once", () => {
    const keys = PANELS.flatMap(klass => boardAssets(klass).map(a => a.key));
    expect(keys).toHaveLength(ASSETS.length);
    expect(new Set(keys)).toEqual(new Set(ASSETS.map(a => a.key)));
  });

  it("keeps Asset Board panel membership disjoint", () => {
    const seen = new Map<string, string>();
    for (const klass of PANELS) {
      for (const asset of boardAssets(klass)) {
        expect(
          seen.has(asset.key),
          `${asset.key} listed in ${seen.get(asset.key)} and ${klass}`
        ).toBe(false);
        seen.set(asset.key, klass);
      }
    }
  });
});
