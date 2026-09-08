/**
 * USGS all-week earthquake feed — no key required.
 *
 * Magnitude bands and depth classes match the Monitor SEIS spec.
 */
import { fetchJson } from "./http";

export type QuakeBand = "MAJOR" | "STRONG" | "MODERATE" | "LIGHT";
export type DepthClass = "SHALLOW" | "INTERMEDIATE" | "DEEP" | "VERY DEEP";

export type Quake = {
  id: string;
  mag: number;
  depthKm: number;
  place: string;
  lon: number;
  lat: number;
  time: string;
  url: string;
  band: QuakeBand;
  depthClass: DepthClass;
};

type UsgsFeature = {
  id?: string;
  properties?: { mag?: number | null; place?: string; time?: number; url?: string };
  geometry?: { coordinates?: number[] };
};

type UsgsFeed = { features?: UsgsFeature[] };

export function bandOf(mag: number): QuakeBand {
  if (mag >= 7) return "MAJOR";
  if (mag >= 6) return "STRONG";
  if (mag >= 5) return "MODERATE";
  return "LIGHT";
}

export function depthClassOf(km: number): DepthClass {
  if (km < 30) return "SHALLOW";
  if (km < 70) return "INTERMEDIATE";
  if (km < 300) return "DEEP";
  return "VERY DEEP";
}

export function projectQuake(f: UsgsFeature): Quake | null {
  const mag = f.properties?.mag;
  const coords = f.geometry?.coordinates;
  if (typeof mag !== "number" || !coords || coords.length < 2) return null;
  const lon = coords[0];
  const lat = coords[1];
  const depthKm = typeof coords[2] === "number" ? coords[2] : 0;
  const time = f.properties?.time;
  return {
    id: f.id ?? `${lon},${lat},${time ?? 0}`,
    mag,
    depthKm,
    place: f.properties?.place ?? "",
    lon,
    lat,
    time: typeof time === "number" ? new Date(time).toISOString() : new Date().toISOString(),
    url: f.properties?.url ?? "https://earthquake.usgs.gov/",
    band: bandOf(mag),
    depthClass: depthClassOf(depthKm),
  };
}

export async function fetchQuakes(): Promise<Quake[]> {
  const raw = await fetchJson<UsgsFeed>(
    "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson",
    { timeoutMs: 15000 },
  );
  return (raw.features ?? []).map(projectQuake).filter((q): q is Quake => q != null);
}
