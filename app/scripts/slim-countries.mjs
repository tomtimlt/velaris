import { mkdirSync, writeFileSync, statSync } from "node:fs";

const SRC =
  "https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_110m_admin_0_countries.geojson";
const OUT = "public/geo/countries-110m.geojson";

mkdirSync("public/geo", { recursive: true });

const res = await fetch(SRC);
if (!res.ok) throw new Error(`download failed ${res.status}`);
const gj = await res.json();

/** Area-weighted centroid of the largest outer ring. Unwraps antimeridian spans. */
function centroid(geom) {
  let rings = [];
  if (geom.type === "Polygon") rings = [geom.coordinates[0]];
  else if (geom.type === "MultiPolygon") rings = geom.coordinates.map((p) => p[0]);

  let best = rings[0];
  let bestArea = -1;
  for (const ring of rings) {
    const a = ringArea(unwrap(ring));
    if (a > bestArea) {
      bestArea = a;
      best = ring;
    }
  }
  const pts = unwrap(best ?? []);
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [x0, y0] = pts[j];
    const [x1, y1] = pts[i];
    const cross = x0 * y1 - x1 * y0;
    a += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  a *= 0.5;
  if (!a) {
    const n = pts.length || 1;
    const sx = pts.reduce((s, p) => s + p[0], 0);
    const sy = pts.reduce((s, p) => s + p[1], 0);
    return [round(sx / n), round(sy / n)];
  }
  let lon = cx / (6 * a);
  const lat = cy / (6 * a);
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return [round(lon), round(lat)];
}

function unwrap(ring) {
  if (!ring?.length) return [];
  const out = ring.map(([x, y]) => [x, y]);
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1][0];
    let lon = out[i][0];
    while (lon - prev > 180) lon -= 360;
    while (lon - prev < -180) lon += 360;
    out[i][0] = lon;
  }
  return out;
}

function ringArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return Math.abs(a);
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}

const features = [];
for (const f of gj.features) {
  const p = f.properties || {};
  let iso2 = p.ISO_A2_EH || p.ISO_A2 || p.iso_a2;
  if (!iso2 || iso2 === "-99") continue;
  iso2 = String(iso2).toUpperCase();
  if (iso2.length !== 2) continue;
  const iso3 = String(p.ISO_A3_EH || p.ISO_A3 || p.ADM0_A3 || "").toUpperCase();
  const name = p.NAME_EN || p.NAME || p.ADMIN || iso2;
  const nameFr = p.NAME_FR || name;
  const [lon, lat] = centroid(f.geometry);
  features.push({
    type: "Feature",
    properties: { iso2, iso3, name, name_fr: nameFr, lon, lat },
    geometry: f.geometry,
  });
}

writeFileSync(OUT, JSON.stringify({ type: "FeatureCollection", features }));
writeFileSync(
  "scripts/country-meta.json",
  JSON.stringify(
    features.map((f) => f.properties).sort((a, b) => a.iso2.localeCompare(b.iso2)),
    null,
    2,
  ),
);
console.log("features", features.length, "bytes", statSync(OUT).size);
console.log(
  features
    .filter((f) => ["US", "FJ", "RU", "NZ", "FR"].includes(f.properties.iso2))
    .map((f) => f.properties),
);
