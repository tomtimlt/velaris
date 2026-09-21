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

/**
 * Rasterizes `image` (a decoded flag) clipped to `ring`'s own outline,
 * stretched to that ring's bounding box — not tiled, not centered. The
 * result is transparent everywhere outside the country's shape, so it can
 * sit on a MapLibre `image` source positioned at the same bounding box and
 * read as "this country filled with its flag" rather than a sticker on top
 * of it.
 */
export function buildFlagOverlay(
  ring: Position[],
  image: CanvasImageSource
): FlagOverlay | null {
  const bounds = ringBounds(ring);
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
  ring.forEach(([lon, lat], i) => {
    const x = ((lon - west) / (east - west)) * width;
    const y = ((mercNorth - mercatorY(lat)) / mercSpan) * height;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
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
