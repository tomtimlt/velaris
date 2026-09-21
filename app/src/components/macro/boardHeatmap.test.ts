import { describe, expect, it } from "vitest";
import { ASSETS, boardAssets } from "../../../api/lib/assets";
import {
  CELL_WEIGHT_FLOOR,
  HEATMAP_PANELS,
  buildHeatmapGroups,
  cellWeight,
  groupScale,
  heatFigureStyle,
  heatFill,
  heatTone,
  HEAT_FLOOR,
  layoutBoardTreemap,
  rectsOverlap,
  squarify,
  type HeatGroup,
  type Rect,
} from "./boardHeatmap";

describe("buildHeatmapGroups", () => {
  it("emits every Asset Board instrument, grouped by board panel", () => {
    const groups = buildHeatmapGroups({});
    expect(groups.map(g => g.klass)).toEqual(HEATMAP_PANELS.map(p => p.klass));
    const keys = groups.flatMap(g => g.cells.map(c => c.key));
    expect(keys).toEqual(
      HEATMAP_PANELS.flatMap(p => boardAssets(p.klass).map(a => a.key))
    );
    expect(new Set(keys)).toEqual(new Set(ASSETS.map(a => a.key)));
  });

  it("keeps extra board listings (country indices and mega-caps)", () => {
    const groups = buildHeatmapGroups({});
    const keys = new Set(groups.flatMap(g => g.cells.map(c => c.key)));
    expect(keys.has("DAX")).toBe(true);
    expect(keys.has("CSI300")).toBe(true);
    expect(keys.has("BRK")).toBe(true);
    expect(keys.has("LLY")).toBe(true);
    expect(
      groups.find(g => g.klass === "equities")?.cells.map(c => c.key)
    ).toEqual(boardAssets("equities").map(a => a.key));
    expect(
      groups.find(g => g.klass === "companies")?.cells.map(c => c.key)
    ).toEqual(boardAssets("companies").map(a => a.key));
  });

  it("overlays quotes without dropping a missed catalogue row", () => {
    const groups = buildHeatmapGroups({
      crypto: {
        series: [
          {
            key: "BTC",
            label: "Bitcoin",
            changePct: 2.5,
            last: 64000,
            digits: 2,
          },
        ],
        unavailable: [{ key: "DOGE", label: "Dogecoin" }],
      },
    });
    const crypto = groups.find(g => g.klass === "crypto");
    expect(crypto?.cells.map(c => c.key)).toEqual(
      boardAssets("crypto").map(a => a.key)
    );
    expect(crypto?.cells.find(c => c.key === "BTC")?.changePct).toBe(2.5);
    expect(crypto?.cells.find(c => c.key === "ETH")?.changePct).toBeNull();
    expect(crypto?.cells.find(c => c.key === "DOGE")?.changePct).toBeNull();
  });
});

describe("heat scale", () => {
  it("never compresses below the class floor", () => {
    expect(groupScale([0.1, -0.2], 1)).toBe(1);
    expect(groupScale([3, -4], 1)).toBe(4);
  });

  it("paints green up and red down from the shared tokens", () => {
    expect(heatFill(2, 2)).toBe("rgb(var(--up) / 1.000)");
    expect(heatFill(-2, 2)).toBe("rgb(var(--down) / 1.000)");
    expect(heatFill(0, 2)).toBe("transparent");
    expect(heatFill(null, 2)).toBe("transparent");
    expect(heatTone(1)).toBe("up");
    expect(heatTone(-0.01)).toBe("down");
    expect(heatTone(0)).toBe("neutral");
    expect(heatTone(null)).toBe("neutral");
  });

  it("puts white figures with a black halo on painted cells, not same-hue type", () => {
    expect(heatFigureStyle(0, 2)).toBeNull();
    expect(heatFigureStyle(null, 2)).toBeNull();
    const ink = heatFigureStyle(2, 2);
    expect(ink?.color).toBe("#FFFFFF");
    expect(ink?.WebkitTextStroke).toContain("#000000");
    expect(ink?.textShadow).toContain("#000000");
    expect(heatFill(2, 2)).toBe("rgb(var(--up) / 1.000)");
  });

  it("caps intensity at the group scale", () => {
    expect(heatFill(99, 2)).toBe(heatFill(2, 2));
    expect(HEAT_FLOOR.forex).toBeLessThan(HEAT_FLOOR.crypto);
  });
});

describe("squarify", () => {
  it("gives a single item the full rectangle", () => {
    const [only] = squarify([{ id: "a", weight: 1 }], {
      x: 0,
      y: 0,
      w: 100,
      h: 50,
    });
    expect(only.rect).toEqual({ x: 0, y: 0, w: 100, h: 50 });
  });

  it("keeps areas proportional to weight", () => {
    const placed = squarify(
      [
        { id: "a", weight: 3 },
        { id: "b", weight: 1 },
      ],
      { x: 0, y: 0, w: 100, h: 100 }
    );
    const area = (r: { rect: Rect }) => r.rect.w * r.rect.h;
    const a = placed.find(p => p.id === "a")!;
    const b = placed.find(p => p.id === "b")!;
    expect(area(a) / area(b)).toBeCloseTo(3, 5);
  });

  it("does not overlap tiles", () => {
    const placed = squarify(
      [
        { id: "a", weight: 4 },
        { id: "b", weight: 3 },
        { id: "c", weight: 2 },
        { id: "d", weight: 1 },
      ],
      { x: 10, y: 20, w: 200, h: 120 }
    );
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        expect(rectsOverlap(placed[i].rect, placed[j].rect)).toBe(false);
      }
    }
  });

  it("keeps equal weights closer to square than a strip", () => {
    const placed = squarify(
      Array.from({ length: 16 }, (_, i) => ({ id: String(i), weight: 1 })),
      { x: 0, y: 0, w: 400, h: 200 }
    );
    for (const p of placed) {
      const aspect = Math.max(p.rect.w / p.rect.h, p.rect.h / p.rect.w);
      expect(aspect).toBeLessThan(4);
    }
  });
});

describe("cellWeight", () => {
  it("floors zero and missing data instead of collapsing to empty", () => {
    expect(cellWeight({ changePct: null })).toBe(CELL_WEIGHT_FLOOR);
    expect(cellWeight({ changePct: 0 })).toBe(CELL_WEIGHT_FLOOR);
    expect(CELL_WEIGHT_FLOOR).toBeGreaterThan(0);
  });

  it("scales with absolute percent once above the floor", () => {
    expect(cellWeight({ changePct: 0.05 })).toBe(0.05);
    expect(cellWeight({ changePct: -2 })).toBe(2);
    expect(cellWeight({ changePct: 2 })).toBeGreaterThan(
      cellWeight({ changePct: 0.05 })
    );
  });
});

describe("layoutBoardTreemap", () => {
  it("places every Asset Board cell inside its class region", () => {
    const groups = buildHeatmapGroups({});
    const layout = layoutBoardTreemap(groups, 1200, 640, 2);
    expect(layout.cells.map(c => c.key).sort()).toEqual(
      groups.flatMap(g => g.cells.map(c => c.key)).sort()
    );
    expect(layout.groups.map(g => g.klass)).toEqual(
      HEATMAP_PANELS.map(p => p.klass)
    );
    for (const cell of layout.cells) {
      expect(cell.rect.w).toBeGreaterThan(0);
      expect(cell.rect.h).toBeGreaterThan(0);
    }
  });

  it("gives a large mover more area than a 0.05% pair, and keeps flats visible", () => {
    const groups: HeatGroup[] = [
      {
        klass: "forex",
        title: "FX",
        scale: 2,
        cells: [
          { key: "BIG", label: "Big", changePct: 2, last: 1.2, digits: 4 },
          { key: "TINY", label: "Tiny", changePct: 0.05, last: 1.0, digits: 4 },
          { key: "FLAT", label: "Flat", changePct: 0, last: 1.0, digits: 4 },
          {
            key: "MISS",
            label: "Miss",
            changePct: null,
            last: null,
            digits: 2,
          },
        ],
      },
    ];
    const layout = layoutBoardTreemap(groups, 800, 400, 0);
    const area = (key: string) => {
      const cell = layout.cells.find(c => c.key === key);
      expect(cell).toBeTruthy();
      return cell!.rect.w * cell!.rect.h;
    };
    expect(area("BIG")).toBeGreaterThan(area("TINY"));
    expect(area("TINY")).toBeGreaterThan(area("FLAT"));
    expect(area("FLAT")).toBeCloseTo(area("MISS"), 5);
    expect(area("BIG") / area("TINY")).toBeCloseTo(2 / 0.05, 5);
    expect(area("FLAT")).toBeGreaterThan(0);
  });

  it("keeps class grouping when every class is present", () => {
    const groups = buildHeatmapGroups({
      forex: {
        series: [
          {
            key: "EURUSD",
            label: "EURUSD",
            changePct: 0.8,
            last: 1.1,
            digits: 4,
          },
        ],
        unavailable: [],
      },
      crypto: {
        series: [
          {
            key: "BTC",
            label: "Bitcoin",
            changePct: 4,
            last: 64000,
            digits: 2,
          },
        ],
        unavailable: [],
      },
    });
    const layout = layoutBoardTreemap(groups, 1200, 640, 2);
    expect(layout.groups.map(g => g.klass)).toEqual(
      HEATMAP_PANELS.map(p => p.klass)
    );
    const btc = layout.cells.find(c => c.key === "BTC")!;
    const crypto = layout.groups.find(g => g.klass === "crypto")!;
    expect(btc.rect.x).toBeGreaterThanOrEqual(crypto.rect.x - 0.01);
    expect(btc.rect.x + btc.rect.w).toBeLessThanOrEqual(
      crypto.rect.x + crypto.rect.w + 0.01
    );
  });
});
