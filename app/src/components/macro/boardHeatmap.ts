import { boardAssets } from "../../../api/lib/assets";

export type BoardClass = Parameters<typeof boardAssets>[0];

/** Same classes Asset Board fetches, in page order. */
export const HEATMAP_PANELS = [
  { klass: "forex", title: "FX" },
  { klass: "equities", title: "Equities" },
  { klass: "commodities", title: "Commodities" },
  { klass: "crypto", title: "Crypto" },
  { klass: "companies", title: "Mega Caps" },
] as const satisfies ReadonlyArray<{ klass: BoardClass; title: string }>;

export type HeatQuote = {
  key: string;
  label: string;
  changePct: number;
  last: number;
  digits: number;
};

export type HeatCell = {
  key: string;
  label: string;
  changePct: number | null;
  last: number | null;
  digits: number;
};

export type HeatGroup = {
  klass: BoardClass;
  title: string;
  scale: number;
  cells: HeatCell[];
};

export type Rect = { x: number; y: number; w: number; h: number };

export type PlacedGroup = {
  klass: BoardClass;
  title: string;
  scale: number;
  rect: Rect;
};

export type PlacedCell = HeatCell & { scale: number; rect: Rect };

/** Strip above each class region — Figma Heat Map group header (~26px). */
export const GROUP_HEADER = 22;

/** Minimum |%| that still paints a full-strength cell, per class. */
export const HEAT_FLOOR: Record<BoardClass, number> = {
  forex: 0.4,
  equities: 0.8,
  commodities: 1,
  crypto: 1.5,
  companies: 1,
};

export function groupScale(values: number[], floor: number): number {
  let maxAbs = floor;
  for (const value of values) {
    const abs = Math.abs(value);
    if (abs > maxAbs) maxAbs = abs;
  }
  return maxAbs;
}

/** Red/green fill using the terminal up/down tokens. Intensity tracks |change|/scale. */
export function heatFill(changePct: number | null, scale: number): string {
  if (changePct == null || changePct === 0 || scale <= 0) return "transparent";
  const t = Math.min(1, Math.abs(changePct) / scale);
  const alpha = (0.28 + t * 0.72).toFixed(3);
  return changePct > 0
    ? `rgb(var(--up) / ${alpha})`
    : `rgb(var(--down) / ${alpha})`;
}

export function heatTone(changePct: number | null): "up" | "down" | "neutral" {
  if (changePct == null || changePct === 0) return "neutral";
  return changePct > 0 ? "up" : "down";
}

export type HeatFigureStyle = {
  color: string;
  textShadow: string;
  WebkitTextStroke: string;
  paintOrder: "stroke fill";
};

/**
 * Ink for type sitting on `heatFill` tiles. Fills stay red/green; figures
 * go white with a black halo so +/−% is readable on a same-hue cell.
 */
export function heatFigureStyle(
  changePct: number | null,
  scale: number
): HeatFigureStyle | null {
  if (changePct == null || changePct === 0 || scale <= 0) return null;
  return {
    color: "#FFFFFF",
    WebkitTextStroke: "0.45px #000000",
    paintOrder: "stroke fill",
    textShadow:
      "-1px 0 0 #000000, 1px 0 0 #000000, 0 -1px 0 #000000, 0 1px 0 #000000, 0 0 4px rgba(0,0,0,0.7)",
  };
}

/**
 * One cell per Asset Board instrument. Quotes overlay the catalogue so a
 * Yahoo miss still occupies its slot instead of shrinking the universe.
 */
export function buildHeatmapGroups(
  quotes: Partial<
    Record<
      BoardClass,
      { series: HeatQuote[]; unavailable: { key: string; label: string }[] }
    >
  >
): HeatGroup[] {
  return HEATMAP_PANELS.map(panel => {
    const payload = quotes[panel.klass];
    const byKey = new Map((payload?.series ?? []).map(s => [s.key, s]));
    const cells: HeatCell[] = boardAssets(panel.klass).map(asset => {
      const hit = byKey.get(asset.key);
      if (!hit) {
        return {
          key: asset.key,
          label: asset.label,
          changePct: null,
          last: null,
          digits: 2,
        };
      }
      return {
        key: hit.key,
        label: hit.label,
        changePct: hit.changePct,
        last: hit.last,
        digits: hit.digits,
      };
    });
    const scale = groupScale(
      cells.flatMap(c => (c.changePct == null ? [] : [c.changePct])),
      HEAT_FLOOR[panel.klass]
    );
    return { klass: panel.klass, title: panel.title, scale, cells };
  });
}

type AreaItem<T> = { item: T; area: number };

function shortestEdge(rect: Rect): number {
  return Math.min(rect.w, rect.h);
}

function worst<T>(row: AreaItem<T>[], length: number): number {
  if (row.length === 0 || length <= 0) return Infinity;
  let sum = 0;
  let min = Infinity;
  let max = 0;
  for (const r of row) {
    sum += r.area;
    if (r.area < min) min = r.area;
    if (r.area > max) max = r.area;
  }
  if (min <= 0) return Infinity;
  const len2 = length * length;
  const sum2 = sum * sum;
  return Math.max((len2 * max) / sum2, sum2 / (len2 * min));
}

function flush<T>(
  row: AreaItem<T>[],
  rect: Rect,
  out: Array<T & { rect: Rect }>
): Rect {
  const sum = row.reduce((s, r) => s + r.area, 0);
  if (sum <= 0) return rect;

  if (rect.w < rect.h) {
    const h = Math.min(rect.h, sum / rect.w);
    let x = rect.x;
    for (let i = 0; i < row.length; i++) {
      const isLast = i === row.length - 1;
      const w = isLast ? rect.x + rect.w - x : row[i].area / h;
      out.push({ ...row[i].item, rect: { x, y: rect.y, w, h } });
      x += w;
    }
    return { x: rect.x, y: rect.y + h, w: rect.w, h: rect.h - h };
  }

  const w = Math.min(rect.w, sum / rect.h);
  let y = rect.y;
  for (let i = 0; i < row.length; i++) {
    const isLast = i === row.length - 1;
    const h = isLast ? rect.y + rect.h - y : row[i].area / w;
    out.push({ ...row[i].item, rect: { x: rect.x, y, w, h } });
    y += h;
  }
  return { x: rect.x + w, y: rect.y, w: rect.w - w, h: rect.h };
}

/**
 * Squarified treemap (Bruls / van Wijk). Areas are proportional to `weight`.
 * Used for the Market Overview heat map instead of a uniform grid.
 */
export function squarify<T extends { weight: number }>(
  items: T[],
  rect: Rect
): Array<T & { rect: Rect }> {
  const total = items.reduce((s, i) => s + Math.max(0, i.weight), 0);
  if (total <= 0 || rect.w <= 0 || rect.h <= 0) return [];

  const queue: AreaItem<T>[] = items
    .filter(i => i.weight > 0)
    .map(i => ({ item: i, area: (i.weight / total) * rect.w * rect.h }));

  const out: Array<T & { rect: Rect }> = [];
  let remaining = { ...rect };
  let row: AreaItem<T>[] = [];

  while (queue.length > 0) {
    const next = queue[0];
    const trial = [...row, next];
    const length = shortestEdge(remaining);
    if (row.length === 0 || worst(row, length) >= worst(trial, length)) {
      row = trial;
      queue.shift();
    } else {
      remaining = flush(row, remaining, out);
      row = [];
    }
  }
  if (row.length > 0) flush(row, remaining, out);
  return out;
}

export function applyGap(rect: Rect, gap: number): Rect {
  const gx = Math.min(gap, Math.max(0, rect.w));
  const gy = Math.min(gap, Math.max(0, rect.h));
  return {
    x: rect.x + gx / 2,
    y: rect.y + gy / 2,
    w: Math.max(0, rect.w - gx),
    h: Math.max(0, rect.h - gy),
  };
}

/**
 * Quiet / missing tiles keep a sliver of area so they stay visible and
 * clickable. Anything at or above this |%| scales area linearly.
 */
export const CELL_WEIGHT_FLOOR = 0.04;

/**
 * Treemap area weight: |changePct|, floored so 0 / null still paint.
 * A 2% mover is 50× a 0.04% (floor) tile; a 0.05% pair is slightly above floor.
 */
export function cellWeight(cell: Pick<HeatCell, "changePct">): number {
  const mag = cell.changePct == null ? 0 : Math.abs(cell.changePct);
  return Math.max(CELL_WEIGHT_FLOOR, mag);
}

/**
 * Two-level treemap: class regions stay intact, sized by the sum of
 * instrument weights, then cells inside each region scale with |changePct|.
 */
export function layoutBoardTreemap(
  groups: HeatGroup[],
  width: number,
  height: number,
  gap = 2
): { groups: PlacedGroup[]; cells: PlacedCell[] } {
  if (width <= 0 || height <= 0) return { groups: [], cells: [] };

  const populated = groups.filter(g => g.cells.length > 0);
  const groupNodes = populated.map(g => ({
    klass: g.klass,
    title: g.title,
    scale: g.scale,
    cells: g.cells,
    weight: g.cells.reduce((sum, c) => sum + cellWeight(c), 0),
  }));

  const placedGroups = squarify(groupNodes, {
    x: 0,
    y: 0,
    w: width,
    h: height,
  });
  const groupsOut: PlacedGroup[] = [];
  const cells: PlacedCell[] = [];

  for (const g of placedGroups) {
    const grect = applyGap(g.rect, gap);
    groupsOut.push({
      klass: g.klass,
      title: g.title,
      scale: g.scale,
      rect: grect,
    });
    const inner = {
      x: grect.x,
      y: grect.y + GROUP_HEADER,
      w: grect.w,
      h: Math.max(0, grect.h - GROUP_HEADER),
    };
    const weighted = g.cells.map(c => ({
      ...c,
      scale: g.scale,
      weight: cellWeight(c),
    }));
    for (const cell of squarify(weighted, inner)) {
      cells.push({ ...cell, rect: applyGap(cell.rect, gap) });
    }
  }

  return { groups: groupsOut, cells };
}

export function rectsOverlap(a: Rect, b: Rect, eps = 0.01): boolean {
  return (
    a.x + a.w > b.x + eps &&
    b.x + b.w > a.x + eps &&
    a.y + a.h > b.y + eps &&
    b.y + b.h > a.y + eps
  );
}
