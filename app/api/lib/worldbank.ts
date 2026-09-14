/**
 * World Bank open data — no key required.
 *
 * Used as the fallback for international CPI and unemployment: FRED's
 * OECD-sourced series for Japan, the UK, Canada and Switzerland stopped
 * updating years ago, and an annual figure from last year beats a monthly one
 * from 2021.
 */
import { fetchJson } from "./http";
import { countryByIso2, countryByIso3 } from "./countries";

export type WorldBankPoint = { date: string; value: number };

type Row = {
  date?: string;
  value?: number | null;
  countryiso3code?: string;
  country?: { id?: string; value?: string };
};

export const WB_INFLATION = "FP.CPI.TOTL.ZG";
/** CPI index (2010 = 100) — use when a YoY transform will be applied locally. */
export const WB_CPI_INDEX = "FP.CPI.TOTL";
export const WB_UNEMPLOYMENT = "SL.UEM.TOTL.ZS";
export const WB_GDP_GROWTH = "NY.GDP.MKTP.KD.ZG";
export const WB_DEBT = "GC.DOD.TOTL.GD.ZS";
export const WB_CURRENT_ACCOUNT = "BN.CAB.XOKA.GD.ZS";
export const WB_POPULATION = "SP.POP.TOTL";

/**
 * ISO2 codes for the World Bank API.
 *
 * `EU` maps to XC, the World Bank's aggregate for the euro area rather than
 * for the political union — the same 20-member perimeter the ECB sets rates
 * for, which is what the region actually reports on.
 */
export const WB_COUNTRIES: Record<string, string> = {
  US: "US",
  FR: "FR",
  UK: "GB",
  JP: "JP",
  CA: "CA",
  CH: "CH",
  CN: "CN",
  EU: "XC",
  AU: "AU",
  NZ: "NZ",
};

/** Full annual history, oldest first. Throws when the Bank has no observations. */
export async function fetchWorldBankSeries(
  country: string,
  indicator: string,
): Promise<WorldBankPoint[]> {
  const raw = await fetchJson<[unknown, Row[] | null]>(
    `https://api.worldbank.org/v2/country/${country}/indicator/${indicator}?format=json&per_page=80`,
    { timeoutMs: 15000 },
  );
  const points = (raw?.[1] ?? [])
    .filter(
      (r): r is Row & { date: string; value: number } =>
        r?.date != null && typeof r.value === "number",
    )
    .map((r) => ({
      date: r.date.length === 4 ? `${r.date}-01-01` : r.date,
      value: r.value,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (points.length === 0) {
    throw new Error(`World Bank: no observations for ${country}/${indicator}`);
  }
  return points;
}

/** Most recent non-null annual observation for an indicator. */
export async function fetchWorldBankLatest(
  country: string,
  indicator: string,
): Promise<WorldBankPoint | null> {
  try {
    const raw = await fetchJson<[unknown, Row[] | null]>(
      `https://api.worldbank.org/v2/country/${country}/indicator/${indicator}?format=json&per_page=60`,
      { timeoutMs: 15000 },
    );
    const rows = (raw?.[1] ?? []).filter(
      (r): r is Row & { date: string; value: number } =>
        r?.date != null && typeof r.value === "number",
    );
    if (rows.length === 0) return null;
    rows.sort((a, b) => Number(b.date) - Number(a.date));
    // Annual series — pin to year end so the client can date it.
    return { date: `${rows[0].date}-12-31`, value: rows[0].value };
  } catch {
    return null;
  }
}

export type WorldBankCountryPoint = WorldBankPoint & { iso2: string; iso3: string };

/**
 * Latest non-empty observation for every country the Bank covers.
 *
 * `mrnev=1` asks for the most recent non-empty value so we do not have to
 * page through history; aggregates (WLD, EUU, …) are dropped against the
 * Monitor country register.
 */
export async function fetchWorldBankAll(indicator: string): Promise<WorldBankCountryPoint[]> {
  const raw = await fetchJson<[unknown, Row[] | null]>(
    `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&mrnev=1&per_page=400`,
    { timeoutMs: 20000 },
  );
  const out: WorldBankCountryPoint[] = [];
  for (const row of raw?.[1] ?? []) {
    if (row?.date == null || typeof row.value !== "number") continue;
    const iso3 = (row.countryiso3code ?? "").toUpperCase();
    const iso2raw = (row.country?.id ?? "").toUpperCase();
    const country = (iso3 && countryByIso3(iso3)) || (iso2raw && countryByIso2(iso2raw)) || undefined;
    if (!country) continue;
    out.push({
      iso2: country.iso2,
      iso3: country.iso3,
      date: row.date.length === 4 ? `${row.date}-12-31` : row.date,
      value: row.value,
    });
  }
  return out;
}
