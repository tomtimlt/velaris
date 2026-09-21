import type { Position } from "geojson";
import { ringBounds, type LonLatBounds } from "@/lib/macroWorldGlobe";

/** Longest edge of the rasterized flag, in pixels. */
const FLAG_RASTER_MAX_DIM = 768;
const FLAG_RASTER_MIN_DIM = 64;

export type FlagOverlay = {
  dataUrl: string;
  /** ImageSource order: top-left, top-right, bottom-right, bottom-left. */
  coordinates: [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
  ];
};

/**
 * A MapLibre `image` source doesn't paint by latitude — it places the four
 * corners at their projected (Web Mercator) positions and interpolates the
 * texture linearly between them. Mercator's vertical scale grows with
 * latitude, so for a country spanning real latitude range (Canada's ring
 * reaches past 70°N) "linear in latitude" and "linear in Mercator" land in
 * very different places — the flag would sit correctly at the equator and
 * drift further off the coastline the further north the ring goes. Clipping
 * against this instead of raw latitude keeps the raster aligned with what
 * MapLibre actually draws.
 */
function mercatorY(latDeg: number): number {
  const lat = (latDeg * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + lat / 2));
}

function canvasSize(bounds: LonLatBounds): { width: number; height: number } {
  const w = bounds.east - bounds.west;
  const h = mercatorY(bounds.north) - mercatorY(bounds.south);
  const wide = w >= h;
  const width = wide
    ? FLAG_RASTER_MAX_DIM
    : Math.max(FLAG_RASTER_MIN_DIM, Math.round(FLAG_RASTER_MAX_DIM * (w / h)));
  const height = wide
    ? Math.max(FLAG_RASTER_MIN_DIM, Math.round(FLAG_RASTER_MAX_DIM * (h / w)))
    : FLAG_RASTER_MAX_DIM;
  return { width, height };
}

function combineBounds(bounds: LonLatBounds[]): LonLatBounds {
  return bounds.reduce((acc, b) => ({
    west: Math.min(acc.west, b.west),
    south: Math.min(acc.south, b.south),
    east: Math.max(acc.east, b.east),
    north: Math.max(acc.north, b.north),
  }));
}

/**
 * Rasterizes `image` (a decoded flag) clipped to the union of `rings`,
 * stretched once over their combined bounding box — not tiled, not
 * centered, and not repeated per ring. Pass a single country's mainland
 * ring for a national flag, or every member's ring for a bloc like the EU
 * so the whole union reads as one flag draped across it (only the member
 * whose shape happens to sit under the flag's own emblem shows it; the
 * rest simply show whatever plain part of the flag falls over them — the
 * same as a real paper map printed with one flag over a multi-country
 * region). The result is transparent everywhere outside every ring, so it
 * can sit on a MapLibre `image` source positioned at that combined
 * bounding box and read as "this area filled with its flag" rather than a
 * sticker on top of it.
 */
export function buildFlagOverlay(
  rings: Position[][],
  image: CanvasImageSource
): FlagOverlay | null {
  if (rings.length === 0) return null;
  const bounds = combineBounds(rings.map(ringBounds));
  const { west, south, east, north } = bounds;
  if (!(east > west) || !(north > south)) return null;

  const { width, height } = canvasSize(bounds);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const mercNorth = mercatorY(north);
  const mercSouth = mercatorY(south);
  const mercSpan = mercNorth - mercSouth;

  ctx.save();
  ctx.beginPath();
  for (const ring of rings) {
    ring.forEach(([lon, lat], i) => {
      const x = ((lon - west) / (east - west)) * width;
      const y = ((mercNorth - mercatorY(lat)) / mercSpan) * height;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }
  ctx.clip();
  ctx.drawImage(image, 0, 0, width, height);
  ctx.restore();

  let dataUrl: string;
  try {
    dataUrl = canvas.toDataURL("image/png");
  } catch {
    return null;
  }

  return {
    dataUrl,
    coordinates: [
      [west, north],
      [east, north],
      [east, south],
      [west, south],
    ],
  };
}
