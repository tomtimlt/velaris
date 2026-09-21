import type { Map as MapLibreMap } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import {
  CONSULTABLE_NATIONAL_ISOS,
  EU_FLAG_ALIGN_ISOS,
  EU_ZONE_ISOS,
  clipPolygonsForFlag,
  featureByIso,
  featuresWithIso,
  flagUrl,
  lonLatBBox,
  type FlagCode,
  type PolygonCoords,
} from "@/lib/macroWorldGlobe";

export const FLAG_OPACITY = 0.86;
const FLAG_MAX_DIM = 1280;

export type FlagBitmap = {
  image: CanvasImageSource;
  opaque: { x: number; y: number; w: number; h: number };
  width: number;
  height: number;
};

export type FlagAtlas = Partial<Record<FlagCode, FlagBitmap>>;

export type FlagPlacement = {
  code: FlagCode;
  polygons: PolygonCoords[];
  bbox: [number, number, number, number];
};

function imageSize(img: CanvasImageSource): { w: number; h: number } {
  if (img instanceof HTMLImageElement) {
    return { w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
  }
  if (img instanceof HTMLCanvasElement) {
    return { w: img.width, h: img.height };
  }
  if (typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap) {
    return { w: img.width, h: img.height };
  }
  const anyImg = img as { width: number; height: number };
  return { w: anyImg.width, h: anyImg.height };
}

function opaqueRect(
  img: CanvasImageSource,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { x: 0, y: 0, w, h };
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return { x: 0, y: 0, w, h };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

async function loadOne(src: string): Promise<FlagBitmap | null> {
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    await img.decode();
    const natural = imageSize(img);
    const max = Math.max(natural.w, natural.h);
    let image: CanvasImageSource = img;
    let width = natural.w;
    let height = natural.h;
    if (max > FLAG_MAX_DIM) {
      const scale = FLAG_MAX_DIM / max;
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(natural.w * scale));
      c.height = Math.max(1, Math.round(natural.h * scale));
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      image = c;
      width = c.width;
      height = c.height;
    }
    return { image, opaque: opaqueRect(image, width, height), width, height };
  } catch {
    return null;
  }
}

export async function loadFlagAtlas(): Promise<FlagAtlas> {
  const codes = Object.keys({
    US: 1,
    CA: 1,
    FR: 1,
    GB: 1,
    CH: 1,
    CN: 1,
    JP: 1,
    AU: 1,
    NZ: 1,
    EU: 1,
  }) as FlagCode[];
  const entries = await Promise.all(
    codes.map(async code => {
      const bmp = await loadOne(flagUrl(code));
      return [code, bmp] as const;
    })
  );
  const atlas: FlagAtlas = {};
  for (const [code, bmp] of entries) {
    if (bmp) atlas[code] = bmp;
  }
  return atlas;
}

export function placementsFromCountries(fc: FeatureCollection): FlagPlacement[] {
  const out: FlagPlacement[] = [];

  const euClip = featuresWithIso(fc, EU_ZONE_ISOS).flatMap(f =>
    clipPolygonsForFlag(String(f.properties?.iso2 ?? ""), f)
  );
  const euAlign = featuresWithIso(fc, EU_FLAG_ALIGN_ISOS).flatMap(f =>
    clipPolygonsForFlag(String(f.properties?.iso2 ?? ""), f)
  );
  const euBbox = lonLatBBox(euAlign.length ? euAlign : euClip);
  if (euClip.length && euBbox) {
    out.push({ code: "EU", polygons: euClip, bbox: euBbox });
  }

  for (const iso of CONSULTABLE_NATIONAL_ISOS) {
    const feature = featureByIso(fc, iso);
    if (!feature) continue;
    const polygons = clipPolygonsForFlag(iso, feature);
    const bbox = lonLatBBox(polygons);
    if (!polygons.length || !bbox) continue;
    out.push({ code: iso, polygons, bbox });
  }
  return out;
}

function addPolygonsToPath(
  ctx: CanvasRenderingContext2D,
  map: MapLibreMap,
  polygons: PolygonCoords[],
  maxSpan: number
) {
  for (const poly of polygons) {
    const outer = poly[0];
    if (!outer?.length) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    const pts: { x: number; y: number }[][] = [];
    for (const ring of poly) {
      const ringPts: { x: number; y: number }[] = [];
      for (const pos of ring) {
        const p = map.project([pos[0], pos[1]]);
        ringPts.push(p);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
      }
      pts.push(ringPts);
    }
    if (maxX - minX > maxSpan) continue;
    for (const ringPts of pts) {
      if (ringPts.length < 3) continue;
      ctx.moveTo(ringPts[0].x, ringPts[0].y);
      for (let i = 1; i < ringPts.length; i++) {
        ctx.lineTo(ringPts[i].x, ringPts[i].y);
      }
      ctx.closePath();
    }
  }
}

function drawGeoreferenced(
  ctx: CanvasRenderingContext2D,
  map: MapLibreMap,
  bmp: FlagBitmap,
  bbox: [number, number, number, number],
  maxSpan: number
) {
  const [west, south, east, north] = bbox;
  const nw = map.project([west, north]);
  const ne = map.project([east, north]);
  const sw = map.project([west, south]);
  const se = map.project([east, south]);
  const xs = [nw.x, ne.x, sw.x, se.x];
  const ys = [nw.y, ne.y, sw.y, se.y];
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  if (spanX > maxSpan || spanY > maxSpan) return;
  const area = Math.abs((ne.x - nw.x) * (sw.y - nw.y) - (sw.x - nw.x) * (ne.y - nw.y));
  if (area < 24) return;
  const { opaque } = bmp;
  if (opaque.w < 2 || opaque.h < 2) return;
  ctx.save();
  ctx.transform(
    (ne.x - nw.x) / opaque.w,
    (ne.y - nw.y) / opaque.w,
    (sw.x - nw.x) / opaque.h,
    (sw.y - nw.y) / opaque.h,
    nw.x,
    nw.y
  );
  ctx.drawImage(
    bmp.image,
    opaque.x,
    opaque.y,
    opaque.w,
    opaque.h,
    0,
    0,
    opaque.w,
    opaque.h
  );
  ctx.restore();
}

export function paintClippedFlags(
  map: MapLibreMap,
  canvas: HTMLCanvasElement,
  atlas: FlagAtlas,
  placements: FlagPlacement[],
  visibleIsos: ReadonlySet<string>
) {
  const wrap = canvas.parentElement;
  const cssW = wrap?.clientWidth || canvas.clientWidth;
  const cssH = wrap?.clientHeight || canvas.clientHeight;
  if (cssW < 2 || cssH < 2) return;
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.round(cssW * dpr);
  const ph = Math.round(cssH * dpr);
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.globalAlpha = FLAG_OPACITY;
  const maxSpan = cssW * 0.92;

  for (const place of placements) {
    const bmp = atlas[place.code];
    if (!bmp) continue;
    const visible =
      place.code === "EU"
        ? EU_ZONE_ISOS.some(iso => visibleIsos.has(iso))
        : visibleIsos.has(place.code);
    if (!visible) continue;
    ctx.save();
    ctx.beginPath();
    addPolygonsToPath(ctx, map, place.polygons, maxSpan);
    ctx.clip("evenodd");
    drawGeoreferenced(ctx, map, bmp, place.bbox, maxSpan);
    ctx.restore();
  }
}
