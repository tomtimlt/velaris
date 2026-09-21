import type { Map as MapLibreMap } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import {
  CONSULTABLE_NATIONAL_ISOS,
  EU_ZONE_ISOS,
  centroidOfPolygons,
  clipPolygonsForFlag,
  featureByIso,
  flagUrl,
  lonLatBBox,
  type FlagCode,
  type PolygonCoords,
} from "@/lib/macroWorldGlobe";

export const FLAG_OPACITY = 0.92;
const FLAG_MAX_DIM = 1280;
/** Horizontal slices so a lat-linear PNG follows Mercator vertically. */
export const FLAG_GEO_STRIPS = 64;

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
  lon: number;
  lat: number;
};

export type FlagPlacement = {
  code: FlagCode;
  clip: FlagPart[];
  dest: FlagPart[];
};

export type Rect = { x: number; y: number; w: number; h: number };

/**
 * Country-shaped PNGs often paint neighbouring land we do not clip to.
 * Dest includes that land so the silhouette is not squashed; clip stays
 * the painted ISO set.
 */
const FLAG_DEST_EXTRA_ISOS: Partial<Record<FlagCode, readonly string[]>> = {
  GB: ["IE"],
};

/** Europe silhouette includes UK, France, Norway, Iceland, Switzerland. */
const EU_FLAG_DEST_ISOS = [
  ...EU_ZONE_ISOS,
  "FR",
  "GB",
  "CH",
  "NO",
  "IS",
] as const;

/** Extra degrees on the dest lon/lat box so the PNG silhouette matches land. */
const FLAG_DEST_PAD: Partial<
  Record<FlagCode, { west?: number; east?: number; south?: number; north?: number }>
> = {
  // Union Jack PNG has a wider Irish Sea than Natural Earth; shift dest west
  // so Wales samples GB in the PNG, not the gap.
  GB: { west: 4 },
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

function partForIso(fc: FeatureCollection, iso: string): FlagPart | null {
  const feature = featureByIso(fc, iso);
  if (!feature) return null;
  const polygons = clipPolygonsForFlag(iso, feature);
  if (!polygons.length) return null;
  const c = centroidOfPolygons(polygons);
  const lon =
    typeof feature.properties?.lon === "number" ? feature.properties.lon : c?.[0];
  const lat =
    typeof feature.properties?.lat === "number" ? feature.properties.lat : c?.[1];
  if (lon == null || lat == null) return null;
  return { iso, polygons, lon, lat };
}

export function placementsFromCountries(fc: FeatureCollection): FlagPlacement[] {
  const out: FlagPlacement[] = [];

  const euClip = EU_ZONE_ISOS.map(iso => partForIso(fc, iso)).filter(
    (p): p is FlagPart => p != null
  );
  const euDest = EU_FLAG_DEST_ISOS.map(iso => partForIso(fc, iso)).filter(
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
    const extra = (FLAG_DEST_EXTRA_ISOS[iso] ?? [])
      .map(extraIso => partForIso(fc, extraIso))
      .filter((p): p is FlagPart => p != null);
    out.push({
      code: iso,
      clip: [part],
      dest: extra.length ? [part, ...extra] : [part],
    });
  }
  return out;
}

/** Test helper: geographic bbox of a placement's clip polygons. */
export function placementClipBBox(place: FlagPlacement) {
  return lonLatBBox(place.clip.flatMap(p => p.polygons));
}

function applyDestPad(
  geo: [number, number, number, number],
  code: FlagCode
): [number, number, number, number] {
  const pad = FLAG_DEST_PAD[code];
  if (!pad) return geo;
  return [
    geo[0] - (pad.west ?? 0),
    geo[1] - (pad.south ?? 0),
    geo[2] + (pad.east ?? 0),
    geo[3] + (pad.north ?? 0),
  ];
}

/** Test helper: geographic bbox the PNG is stretched across. */
export function placementDestBBox(place: FlagPlacement) {
  const geo = lonLatBBox(place.dest.flatMap(p => p.polygons));
  return geo ? applyDestPad(geo, place.code) : null;
}

/**
 * Uniform object-fit:cover of `src` into `dest`, centered.
 * Used so a country-shaped PNG keeps its aspect while filling land.
 */
export function coverRect(src: Rect, dest: Rect): Rect {
  if (src.w <= 0 || src.h <= 0 || dest.w <= 0 || dest.h <= 0) {
    return { x: dest.x, y: dest.y, w: dest.w, h: dest.h };
  }
  const scale = Math.max(dest.w / src.w, dest.h / src.h);
  const w = src.w * scale;
  const h = src.h * scale;
  return {
    x: dest.x + (dest.w - w) / 2,
    y: dest.y + (dest.h - h) / 2,
    w,
    h,
  };
}

/** Latitude band `index` of `strips` from north (t=0) to south (t=1). */
export function stripLatRange(
  north: number,
  south: number,
  index: number,
  strips: number = FLAG_GEO_STRIPS
): [number, number] {
  const t0 = index / strips;
  const t1 = (index + 1) / strips;
  return [north + (south - north) * t0, north + (south - north) * t1];
}

type Pt = { x: number; y: number };
type Box = { minX: number; minY: number; maxX: number; maxY: number };

function projectPolygons(
  map: MapLibreMap,
  polygons: PolygonCoords[],
  wrapSpan: number
): { rings: Pt[][]; box: Box } {
  const rings: Pt[][] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of polygons) {
    const outer = poly[0];
    if (!outer || outer.length < 3) continue;
    const pts: Pt[] = [];
    let pMinX = Infinity;
    let pMaxX = -Infinity;
    let ok = true;
    for (const pos of outer) {
      const p = map.project([pos[0], pos[1]]);
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
        ok = false;
        break;
      }
      pts.push({ x: p.x, y: p.y });
      if (p.x < pMinX) pMinX = p.x;
      if (p.x > pMaxX) pMaxX = p.x;
    }
    if (!ok || pts.length < 3 || pMaxX - pMinX > wrapSpan) continue;
    rings.push(pts);
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }
  return { rings, box: { minX, minY, maxX, maxY } };
}

function boxHitsCanvas(box: Box, w: number, h: number): boolean {
  return box.maxX >= 0 && box.maxY >= 0 && box.minX <= w && box.minY <= h;
}

function drawFlagGeoreferenced(
  ctx: CanvasRenderingContext2D,
  map: MapLibreMap,
  bmp: FlagBitmap,
  geo: [number, number, number, number]
) {
  const [west, south, east, north] = geo;
  if (!(east > west) || !(north > south)) return;
  const midLat = (south + north) / 2;
  const left = map.project([west, midLat]);
  const right = map.project([east, midLat]);
  const dx = right.x - left.x;
  if (!(dx > 4) || !Number.isFinite(dx)) return;

  const strips = FLAG_GEO_STRIPS;
  const src = bmp.opaque;
  const overlap = 0.65;
  for (let i = 0; i < strips; i++) {
    const [lat0, lat1] = stripLatRange(north, south, i, strips);
    const y0 = map.project([west, lat0]).y;
    const y1 = map.project([west, lat1]).y;
    if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue;
    const dy = y1 - y0;
    if (Math.abs(dy) < 0.2) continue;
    const sy = src.y + (src.h * i) / strips;
    const sh = Math.max(0.5, src.h / strips);
    ctx.drawImage(
      bmp.image,
      src.x,
      sy,
      src.w,
      sh,
      left.x,
      y0,
      dx,
      dy + (i < strips - 1 ? overlap : 0)
    );
  }
}

export function paintClippedFlags(
  map: MapLibreMap,
  canvas: HTMLCanvasElement,
  atlas: FlagAtlas,
  placements: FlagPlacement[],
  visibleIsos?: ReadonlySet<string>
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
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const wrapSpan = cssW * 1.8;

  for (const place of placements) {
    const bmp = atlas[place.code];
    if (!bmp || bmp.opaque.w < 2 || bmp.opaque.h < 2) continue;
    const clipParts =
      visibleIsos && visibleIsos.size
        ? place.clip.filter(p => visibleIsos.has(p.iso))
        : place.clip;
    if (!clipParts.length) continue;

    const destPolys = place.dest.flatMap(p => p.polygons);
    const geoRaw = lonLatBBox(destPolys);
    if (!geoRaw) continue;
    const geo = applyDestPad(geoRaw, place.code);

    const clip = projectPolygons(
      map,
      clipParts.flatMap(p => p.polygons),
      wrapSpan
    );
    if (!clip.rings.length || !boxHitsCanvas(clip.box, cssW, cssH)) continue;

    ctx.save();
    ctx.beginPath();
    for (const ring of clip.rings) {
      ctx.moveTo(ring[0].x, ring[0].y);
      for (let i = 1; i < ring.length; i++) ctx.lineTo(ring[i].x, ring[i].y);
      ctx.closePath();
    }
    ctx.clip();
    drawFlagGeoreferenced(ctx, map, bmp, geo);
    ctx.restore();
  }
}
