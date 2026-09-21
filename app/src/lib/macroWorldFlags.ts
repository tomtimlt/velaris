import type { Map as MapLibreMap } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import {
  CONSULTABLE_NATIONAL_ISOS,
  EU_FLAG_ALIGN_ISOS,
  EU_ZONE_ISOS,
  clipPolygonsForFlag,
  featureByIso,
  flagUrl,
  lonLatBBox,
  type FlagCode,
  type PolygonCoords,
} from "@/lib/macroWorldGlobe";

export const FLAG_OPACITY = 0.92;
const FLAG_MAX_DIM = 1280;

export type FlagBitmap = {
  image: CanvasImageSource;
  opaque: { x: number; y: number; w: number; h: number };
  width: number;
  height: number;
};

export type FlagAtlas = Partial<Record<FlagCode, FlagBitmap>>;

export type FlagPart = {
  iso: string;
  polygons: PolygonCoords[];
};

export type FlagPlacement = {
  code: FlagCode;
  clip: FlagPart[];
  dest: FlagPart[];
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
  const codes: FlagCode[] = [
    "US",
    "CA",
    "FR",
    "GB",
    "CH",
    "CN",
    "JP",
    "AU",
    "NZ",
    "EU",
  ];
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

function partForIso(
  fc: FeatureCollection,
  iso: string
): FlagPart | null {
  const feature = featureByIso(fc, iso);
  if (!feature) return null;
  const polygons = clipPolygonsForFlag(iso, feature);
  if (!polygons.length) return null;
  return { iso, polygons };
}

export function placementsFromCountries(fc: FeatureCollection): FlagPlacement[] {
  const out: FlagPlacement[] = [];

  const euClip = EU_ZONE_ISOS.map(iso => partForIso(fc, iso)).filter(
    (p): p is FlagPart => p != null
  );
  const euDest = EU_FLAG_ALIGN_ISOS.map(iso => partForIso(fc, iso)).filter(
    (p): p is FlagPart => p != null
  );
  if (euClip.length) {
    out.push({
      code: "EU",
      clip: euClip,
      dest: euDest.length ? euDest : euClip,
    });
  }

  for (const iso of CONSULTABLE_NATIONAL_ISOS) {
    const part = partForIso(fc, iso);
    if (!part) continue;
    out.push({ code: iso, clip: [part], dest: [part] });
  }
  return out;
}

/** Test helper: geographic bbox of a placement's clip polygons. */
export function placementClipBBox(place: FlagPlacement) {
  return lonLatBBox(place.clip.flatMap(p => p.polygons));
}

type Pt = { x: number; y: number };

function projectPolygons(
  map: MapLibreMap,
  polygons: PolygonCoords[],
  maxSpan: number
): { rings: Pt[][]; box: { minX: number; minY: number; maxX: number; maxY: number } } {
  const rings: Pt[][] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of polygons) {
    const projected: Pt[][] = [];
    let pMinX = Infinity;
    let pMaxX = -Infinity;
    for (const ring of poly) {
      if (ring.length < 3) continue;
      const pts: Pt[] = [];
      for (const pos of ring) {
        const p = map.project([pos[0], pos[1]]);
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
          pts.length = 0;
          break;
        }
        pts.push({ x: p.x, y: p.y });
        if (p.x < pMinX) pMinX = p.x;
        if (p.x > pMaxX) pMaxX = p.x;
      }
      if (pts.length >= 3) projected.push(pts);
    }
    if (!projected.length || pMaxX - pMinX > maxSpan) continue;
    for (const pts of projected) {
      rings.push(pts);
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
  }
  return { rings, box: { minX, minY, maxX, maxY } };
}

function visibleParts(
  parts: FlagPart[],
  visibleIsos: ReadonlySet<string>
): PolygonCoords[] {
  const out: PolygonCoords[] = [];
  for (const part of parts) {
    if (visibleIsos.has(part.iso)) out.push(...part.polygons);
  }
  return out;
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
  const maxSpan = cssW * 1.35;

  for (const place of placements) {
    const bmp = atlas[place.code];
    if (!bmp || bmp.opaque.w < 2 || bmp.opaque.h < 2) continue;
    const clipPolys = visibleParts(place.clip, visibleIsos);
    if (!clipPolys.length) continue;
    const destPolys = visibleParts(place.dest, visibleIsos);
    const clip = projectPolygons(map, clipPolys, maxSpan);
    const dest = projectPolygons(
      map,
      destPolys.length ? destPolys : clipPolys,
      maxSpan
    );
    if (!clip.rings.length) continue;
    const { box } = dest.rings.length ? dest : clip;
    const dw = box.maxX - box.minX;
    const dh = box.maxY - box.minY;
    if (dw < 4 || dh < 4) continue;

    ctx.save();
    ctx.beginPath();
    for (const ring of clip.rings) {
      ctx.moveTo(ring[0].x, ring[0].y);
      for (let i = 1; i < ring.length; i++) ctx.lineTo(ring[i].x, ring[i].y);
      ctx.closePath();
    }
    ctx.clip("evenodd");
    ctx.drawImage(
      bmp.image,
      bmp.opaque.x,
      bmp.opaque.y,
      bmp.opaque.w,
      bmp.opaque.h,
      box.minX,
      box.minY,
      dw,
      dh
    );
    ctx.restore();
  }
}
