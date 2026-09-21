import type { Map as MapLibreMap } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import {
  CONSULTABLE_NATIONAL_ISOS,
  EU_FLAG_ALIGN_ISOS,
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

function largestOnly(polygons: PolygonCoords[]): PolygonCoords[] {
  if (polygons.length <= 1) return polygons;
  return [
    polygons.reduce((best, poly) =>
      (poly[0]?.length ?? 0) > (best[0]?.length ?? 0) ? poly : best
    ),
  ];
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
    // Canada (and similar) include tiny arctic islands that stretch the
    // georeference; keep them in the clip but size the PNG to the mainland.
    const destPolygons =
      part.polygons.length > 5 ? largestOnly(part.polygons) : part.polygons;
    out.push({
      code: iso,
      clip: [part],
      dest: [{ ...part, polygons: destPolygons }],
    });
  }
  return out;
}

/** Test helper: geographic bbox of a placement's clip polygons. */
export function placementClipBBox(place: FlagPlacement) {
  return lonLatBBox(place.clip.flatMap(p => p.polygons));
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

function geoBBoxToScreen(
  map: MapLibreMap,
  bbox: [number, number, number, number]
): Box | null {
  const [west, south, east, north] = bbox;
  if (!(east > west) || !(north > south)) return null;
  const nw = map.project([west, north]);
  const se = map.project([east, south]);
  if (
    !Number.isFinite(nw.x) ||
    !Number.isFinite(nw.y) ||
    !Number.isFinite(se.x) ||
    !Number.isFinite(se.y)
  ) {
    return null;
  }
  return {
    minX: Math.min(nw.x, se.x),
    minY: Math.min(nw.y, se.y),
    maxX: Math.max(nw.x, se.x),
    maxY: Math.max(nw.y, se.y),
  };
}

function boxHitsCanvas(box: Box, w: number, h: number): boolean {
  return box.maxX >= 0 && box.maxY >= 0 && box.minX <= w && box.minY <= h;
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
    const geo = lonLatBBox(destPolys);
    if (!geo) continue;
    const destBox = geoBBoxToScreen(map, geo);
    if (!destBox || !boxHitsCanvas(destBox, cssW, cssH)) continue;
    const dw = destBox.maxX - destBox.minX;
    const dh = destBox.maxY - destBox.minY;
    if (dw < 4 || dh < 4) continue;

    const clip = projectPolygons(
      map,
      clipParts.flatMap(p => p.polygons),
      wrapSpan
    );
    if (!clip.rings.length) continue;

    ctx.save();
    ctx.beginPath();
    for (const ring of clip.rings) {
      ctx.moveTo(ring[0].x, ring[0].y);
      for (let i = 1; i < ring.length; i++) ctx.lineTo(ring[i].x, ring[i].y);
      ctx.closePath();
    }
    ctx.clip();
    ctx.drawImage(
      bmp.image,
      bmp.opaque.x,
      bmp.opaque.y,
      bmp.opaque.w,
      bmp.opaque.h,
      destBox.minX,
      destBox.minY,
      dw,
      dh
    );
    ctx.restore();
  }
}
