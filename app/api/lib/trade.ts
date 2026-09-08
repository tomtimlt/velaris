/**
 * Bilateral merchandise trade for the Monitor TRADE layer.
 *
 * Source: CEPII BACI via the Observatory of Economic Complexity (annual
 * exporter → importer totals, already mirror-reconciled). Values are USD.
 * A missing reverse flow is "Not reported", never $0.
 */
import { fetchJson } from "./http";
import { countryByIso3, type Country } from "./countries";

const OEC = "https://api.oec.world/tesseract/data.jsonrecords";
const CUBE = "trade_i_baci_a_92";

export type DirectedFlow = {
  from: string;
  to: string;
  value: number;
  year: number;
};

export type TradeCorridor = {
  id: string;
  from: string;
  to: string;
  fromName: string;
  toName: string;
  lon1: number;
  lat1: number;
  lon2: number;
  lat2: number;
  value: number;
  reverseValue: number | null;
  year: number;
};

export type TradePartner = {
  iso2: string;
  name: string;
  lon: number;
  lat: number;
  exportValue: number | null;
  importValue: number | null;
};

export type TradeLayer = {
  year: number;
  corridors: TradeCorridor[];
  byCountry: Record<
    string,
    { name: string; lon: number; lat: number; partners: TradePartner[] }
  >;
};

type OecYearRow = { Year: number; "Trade Value": number };
type OecFlowRow = {
  "Exporter Country ID": string;
  "Exporter Country": string;
  "Importer Country ID": string;
  "Importer Country": string;
  "Trade Value": number;
};

/** Keep the higher of two mirror declarations of the same directed flow. */
export function keepMax(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a == null && b == null) return null;
  if (a == null) return b ?? null;
  if (b == null) return a;
  return Math.max(a, b);
}

/** $T / $B / $M — never a raw integer once the figure is in the millions. */
export function formatUsd(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
}

/** OEC member ids are `{region}{iso3}` — `nausa` → USA, `eudeu` → DEU. */
export function iso3FromOec(id: string): string | null {
  if (!id || id.length < 5) return null;
  const iso3 = id.slice(-3).toUpperCase();
  return /^[A-Z]{3}$/.test(iso3) ? iso3 : null;
}

export function mergeFlows(rows: DirectedFlow[]): Map<string, DirectedFlow> {
  const out = new Map<string, DirectedFlow>();
  for (const row of rows) {
    if (row.from === row.to || !(row.value > 0)) continue;
    const key = `${row.from}->${row.to}`;
    const prev = out.get(key);
    if (!prev) {
      out.set(key, row);
      continue;
    }
    const value = keepMax(prev.value, row.value) ?? row.value;
    const year = row.year >= prev.year ? row.year : prev.year;
    out.set(key, { ...prev, value, year });
  }
  return out;
}

function corridorOf(
  from: Country,
  to: Country,
  value: number,
  reverse: number | null,
  year: number,
): TradeCorridor {
  return {
    id: `${from.iso2}->${to.iso2}`,
    from: from.iso2,
    to: to.iso2,
    fromName: from.name,
    toName: to.name,
    lon1: from.lon,
    lat1: from.lat,
    lon2: to.lon,
    lat2: to.lat,
    value,
    reverseValue: reverse,
    year,
  };
}

export function projectTrade(flows: DirectedFlow[], topN = 50, partnersN = 10): TradeLayer {
  const merged = mergeFlows(flows);
  const list = [...merged.values()];
  const year = list.reduce((m, f) => Math.max(m, f.year), 0);

  const ranked = list.slice().sort((a, b) => b.value - a.value);
  const corridors: TradeCorridor[] = [];
  for (const f of ranked) {
    if (corridors.length >= topN) break;
    const from = countryByIso3(f.from);
    const to = countryByIso3(f.to);
    if (!from || !to) continue;
    const reverse = merged.get(`${f.to}->${f.from}`)?.value ?? null;
    corridors.push(corridorOf(from, to, f.value, reverse, f.year));
  }

  const byFrom = new Map<string, DirectedFlow[]>();
  for (const f of list) {
    const arr = byFrom.get(f.from) ?? [];
    arr.push(f);
    byFrom.set(f.from, arr);
  }

  const iso2of = (iso3: string) => countryByIso3(iso3);
  const countries = new Set<string>();
  for (const f of list) {
    if (iso2of(f.from)) countries.add(f.from);
    if (iso2of(f.to)) countries.add(f.to);
  }

  const byCountry: TradeLayer["byCountry"] = {};
  for (const iso3 of countries) {
    const focus = iso2of(iso3);
    if (!focus) continue;
    const partnerIso3 = new Set<string>();
    for (const f of byFrom.get(iso3) ?? []) partnerIso3.add(f.to);
    for (const f of list) if (f.to === iso3) partnerIso3.add(f.from);

    const scored: { partner: Country; exportValue: number | null; importValue: number | null; vol: number }[] = [];
    for (const p3 of partnerIso3) {
      const partner = iso2of(p3);
      if (!partner || partner.iso2 === focus.iso2) continue;
      const exportValue = merged.get(`${iso3}->${p3}`)?.value ?? null;
      const importValue = merged.get(`${p3}->${iso3}`)?.value ?? null;
      const vol = (exportValue ?? 0) + (importValue ?? 0);
      if (vol <= 0) continue;
      scored.push({ partner, exportValue, importValue, vol });
    }
    scored.sort((a, b) => b.vol - a.vol);
    byCountry[focus.iso2] = {
      name: focus.name,
      lon: focus.lon,
      lat: focus.lat,
      partners: scored.slice(0, partnersN).map((s) => ({
        iso2: s.partner.iso2,
        name: s.partner.name,
        lon: s.partner.lon,
        lat: s.partner.lat,
        exportValue: s.exportValue,
        importValue: s.importValue,
      })),
    };
  }

  return { year, corridors, byCountry };
}

async function fetchYears(): Promise<number[]> {
  const raw = await fetchJson<{ data?: OecYearRow[] }>(
    `${OEC}?cube=${CUBE}&drilldowns=Year&measures=Trade+Value`,
    { timeoutMs: 20000 },
  );
  return (raw.data ?? []).map((r) => r.Year).filter((y) => Number.isFinite(y));
}

async function fetchYearFlows(year: number): Promise<DirectedFlow[]> {
  const raw = await fetchJson<{ data?: OecFlowRow[] }>(
    `${OEC}?cube=${CUBE}&drilldowns=Exporter+Country,Importer+Country&measures=Trade+Value&include=Year:${year}&limit=50000,0`,
    { timeoutMs: 35000 },
  );
  const out: DirectedFlow[] = [];
  for (const row of raw.data ?? []) {
    const from = iso3FromOec(row["Exporter Country ID"]);
    const to = iso3FromOec(row["Importer Country ID"]);
    const value = row["Trade Value"];
    if (!from || !to || !(value > 0)) continue;
    out.push({ from, to, value, year });
  }
  return out;
}

export async function fetchTrade(): Promise<TradeLayer> {
  const years = await fetchYears();
  if (years.length === 0) throw new Error("OEC: no BACI years");
  const latest = Math.max(...years);
  let flows = await fetchYearFlows(latest);
  if (flows.length === 0 && latest > 1995) {
    flows = await fetchYearFlows(latest - 1);
  }
  if (flows.length === 0) throw new Error("OEC: no bilateral flows");
  return projectTrade(flows);
}
