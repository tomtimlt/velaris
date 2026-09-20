/**
 * Macro series fetch: FRED public CSV locally, first-party stand-ins on Vercel.
 *
 * St. Louis blocks most Vercel egress (the same failure that emptied Macro
 * Stats in production and that `curves.ts` already documents). The keyed FRED
 * JSON API is deliberately not used so the app stays key-less. Cloud fetches
 * go to DBnomics (BLS), Eurostat, ONS, ECB, Yahoo, Treasury, NY Fed and the
 * World Bank — same units as the FRED original so existing transforms still
 * apply. The public BLS API is last-resort only (25 queries per IP per day);
 * quota-free BLS flat files cover CPI/PPI after DBnomics.
 */
import { fetchJson, fetchText, mapLimit } from "./http";
import { WB_CPI_INDEX, WB_UNEMPLOYMENT, fetchWorldBankSeries } from "./worldbank";

export type SeriesPoint = { date: string; value: number };

/**
 * Units of the *raw* FRED series, so values can be rendered at a readable
 * scale. Getting these wrong is how "Retail Sales 763602.0" happens instead of
 * "$763.6B".
 */
export type Unit =
  | "percent"
  | "thousands" // series already expressed in thousands of units/persons
  | "persons" // raw headcount
  | "usd" // dollars per unit
  | "musd" // millions of dollars
  | "busd" // billions of dollars
  | "meur"
  | "mgbp"
  | "index";

export type IndicatorMeta = {
  id: string;
  /** FRED series id. */
  series: string;
  label: string;
  category: string;
  unit: Unit;
  /** Transform applied to the raw series before display. */
  transform?: "yoy" | "mom" | "level" | "diff";
  /** Decimal places for display. */
  digits?: number;
  /** Country the series belongs to. */
  country: string;
};

/**
 * Unit actually displayed once the transform is applied — a year-on-year change
 * is a percentage whatever the underlying series measured.
 */
export function displayUnit(meta: Pick<IndicatorMeta, "unit" | "transform">): Unit {
  return meta.transform === "yoy" || meta.transform === "mom" ? "percent" : meta.unit;
}

/**
 * The indicator library. Grouped exactly as the sidebar renders it.
 * Every series id verified to exist on FRED.
 */
export const INDICATORS: IndicatorMeta[] = [
  // United States — Labor
  { id: "us-nfp", series: "PAYEMS", label: "Nonfarm Payrolls", category: "Labor", unit: "thousands", transform: "diff", country: "US" },
  { id: "us-unrate", series: "UNRATE", label: "Unemployment Rate", category: "Labor", unit: "percent", digits: 1, country: "US" },
  { id: "us-claims", series: "ICSA", label: "Initial Jobless Claims", category: "Labor", unit: "persons", country: "US" },
  { id: "us-ahe", series: "CES0500000003", label: "Average Hourly Earnings", category: "Labor", unit: "usd", digits: 2, country: "US" },
  { id: "us-partic", series: "CIVPART", label: "Participation Rate", category: "Labor", unit: "percent", digits: 1, country: "US" },
  { id: "us-openings", series: "JTSJOL", label: "Job Openings (JOLTS)", category: "Labor", unit: "thousands", country: "US" },

  // United States — Inflation
  { id: "us-cpi", series: "CPIAUCSL", label: "CPI (YoY)", category: "Inflation", unit: "index", transform: "yoy", digits: 1, country: "US" },
  { id: "us-corecpi", series: "CPILFESL", label: "Core CPI (YoY)", category: "Inflation", unit: "index", transform: "yoy", digits: 1, country: "US" },
  { id: "us-pce", series: "PCEPI", label: "PCE (YoY)", category: "Inflation", unit: "index", transform: "yoy", digits: 1, country: "US" },
  { id: "us-corepce", series: "PCEPILFE", label: "Core PCE (YoY)", category: "Inflation", unit: "index", transform: "yoy", digits: 1, country: "US" },
  { id: "us-ppi", series: "PPIACO", label: "PPI (YoY)", category: "Inflation", unit: "index", transform: "yoy", digits: 1, country: "US" },
  { id: "us-5y5y", series: "T5YIFR", label: "5Y5Y Forward Inflation", category: "Inflation", unit: "percent", digits: 2, country: "US" },

  // United States — Growth & Output
  { id: "us-gdp", series: "GDPC1", label: "Real GDP", category: "Growth & Output", unit: "busd", digits: 1, country: "US" },
  { id: "us-indpro", series: "INDPRO", label: "Industrial Production", category: "Growth & Output", unit: "index", digits: 1, country: "US" },
  { id: "us-capacity", series: "TCU", label: "Capacity Utilization", category: "Growth & Output", unit: "percent", digits: 1, country: "US" },

  // United States — Consumption
  { id: "us-retail", series: "RSAFS", label: "Retail Sales", category: "Consumption", unit: "musd", digits: 1, country: "US" },
  { id: "us-sentiment", series: "UMCSENT", label: "U. Michigan Sentiment", category: "Consumption", unit: "index", digits: 1, country: "US" },
  { id: "us-pcereal", series: "PCEC96", label: "Real Consumer Spending", category: "Consumption", unit: "busd", digits: 1, country: "US" },
  { id: "us-savings", series: "PSAVERT", label: "Personal Saving Rate", category: "Consumption", unit: "percent", digits: 1, country: "US" },

  // United States — Housing
  { id: "us-starts", series: "HOUST", label: "Housing Starts", category: "Housing", unit: "thousands", country: "US" },
  { id: "us-permits", series: "PERMIT", label: "Building Permits", category: "Housing", unit: "thousands", country: "US" },
  { id: "us-homes", series: "HSN1F", label: "New Home Sales", category: "Housing", unit: "thousands", country: "US" },
  { id: "us-caseshiller", series: "CSUSHPINSA", label: "Case-Shiller Home Price", category: "Housing", unit: "index", digits: 1, country: "US" },

  // United States — Policy & Rates
  { id: "us-fedfunds", series: "FEDFUNDS", label: "Fed Funds Rate", category: "Policy Rates", unit: "percent", digits: 2, country: "US" },
  { id: "us-dgs10", series: "DGS10", label: "10Y Treasury Yield", category: "Policy Rates", unit: "percent", digits: 2, country: "US" },
  { id: "us-dgs2", series: "DGS2", label: "2Y Treasury Yield", category: "Policy Rates", unit: "percent", digits: 2, country: "US" },
  { id: "us-spread", series: "T10Y2Y", label: "10Y-2Y Spread", category: "Policy Rates", unit: "percent", digits: 2, country: "US" },

  // United States — Surveys & Sentiment
  { id: "us-nfib", series: "USACSCICP02STSAM", label: "Consumer Confidence", category: "Surveys & Sentiment", unit: "index", digits: 1, country: "US" },
  { id: "us-chicagofed", series: "CFNAI", label: "Chicago Fed Activity Index", category: "Surveys & Sentiment", unit: "index", digits: 2, country: "US" },

  // United States — Fiscal & External
  { id: "us-deficit", series: "MTSDS133FMS", label: "Federal Surplus / Deficit", category: "Fiscal", unit: "musd", digits: 1, country: "US" },
  { id: "us-trade", series: "BOPGSTB", label: "Trade Balance", category: "Fiscal", unit: "musd", digits: 1, country: "US" },

  // Euro area
  { id: "ea-cpi", series: "CP0000EZ19M086NEST", label: "HICP (YoY)", category: "Inflation", unit: "index", transform: "yoy", digits: 1, country: "EA" },
  { id: "ea-unrate", series: "LRHUTTTTEZM156S", label: "Unemployment Rate", category: "Labor", unit: "percent", digits: 1, country: "EA" },
  { id: "ea-gdp", series: "CLVMNACSCAB1GQEA19", label: "Real GDP", category: "Growth & Output", unit: "meur", digits: 1, country: "EA" },
  { id: "ea-rate", series: "ECBDFR", label: "ECB Deposit Rate", category: "Policy Rates", unit: "percent", digits: 2, country: "EA" },

  // United Kingdom
  { id: "uk-cpi", series: "GBRCPIALLMINMEI", label: "CPI (YoY)", category: "Inflation", unit: "index", transform: "yoy", digits: 1, country: "UK" },
  { id: "uk-unrate", series: "LRHUTTTTGBM156S", label: "Unemployment Rate", category: "Labor", unit: "percent", digits: 1, country: "UK" },
  { id: "uk-gdp", series: "NGDPRSAXDCGBQ", label: "Real GDP", category: "Growth & Output", unit: "mgbp", digits: 1, country: "UK" },

  // Japan
  { id: "jp-cpi", series: "JPNCPIALLMINMEI", label: "CPI (YoY)", category: "Inflation", unit: "index", transform: "yoy", digits: 1, country: "JP" },
  { id: "jp-unrate", series: "LRHUTTTTJPM156S", label: "Unemployment Rate", category: "Labor", unit: "percent", digits: 1, country: "JP" },
];

export const COUNTRIES = [
  { code: "US", label: "United States" },
  { code: "EA", label: "Euro Area" },
  { code: "UK", label: "United Kingdom" },
  { code: "JP", label: "Japan" },
];

const CSV_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=";
const DBNOMICS_URL = "https://api.db.nomics.world/v22/series";
const EUROSTAT_URL = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data";
const ECB_CSV_URL = "https://data-api.ecb.europa.eu/service/data";
const NYFED_EFFR_URL = "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json";
const TREASURY_YEAR_URL =
  "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=";

type DbnomicsRef = { provider: string; dataset: string; series: string };
type EurostatRef = { dataset: string; filters: Record<string, string> };
type WorldBankRef = { country: string; indicator: string };

/**
 * BLS series on DBnomics — full history, no 25-queries/day cap. The public BLS
 * API is kept as a last resort but is unusable from shared Vercel IPs.
 */
const DBNOMICS_BY_FRED: Record<string, DbnomicsRef> = {
  UNRATE: { provider: "BLS", dataset: "ln", series: "LNS14000000" },
  PAYEMS: { provider: "BLS", dataset: "ce", series: "CES0000000001" },
  CPIAUCSL: { provider: "BLS", dataset: "cu", series: "CUSR0000SA0" },
  CPILFESL: { provider: "BLS", dataset: "cu", series: "CUSR0000SA0L1E" },
  PPIACO: { provider: "BLS", dataset: "wp", series: "WPU00000000" },
  CES0500000003: { provider: "BLS", dataset: "ce", series: "CES0500000003" },
  CIVPART: { provider: "BLS", dataset: "ln", series: "LNS11300000" },
  JTSJOL: { provider: "BLS", dataset: "jt", series: "JTS000000000000000JOL" },
};

const BLS_BY_FRED: Record<string, string> = {
  UNRATE: "LNS14000000",
  PAYEMS: "CES0000000001",
  CPIAUCSL: "CUSR0000SA0",
  CPILFESL: "CUSR0000SA0L1E",
  PPIACO: "WPU00000000",
  CES0500000003: "CES0500000003",
  CIVPART: "LNS11300000",
  JTSJOL: "JTS000000000000000JOL",
};

const YAHOO_BY_FRED: Record<string, string> = {
  DGS10: "^TNX",
  DGS5: "^FVX",
  DGS30: "^TYX",
  DGS3MO: "^IRX",
};

const ECB_BY_FRED: Record<string, string[]> = {
  ECBDFR: ["FM/D.U2.EUR.4F.KR.DFR.LEV", "FM/B.U2.EUR.4F.KR.DFR.LEV"],
  CP0000EZ19M086NEST: ["ICP/M.U2.N.000000.4.INX"],
  LRHUTTTTEZM156S: ["LFSI/M.U2.S.UNEHRT.TOTAL0.15_74.T"],
  CLVMNACSCAB1GQEA19: ["MNA/Q.Y.I8.W2.S1.S1.B.B1GQ._Z._Z._Z.EUR.LR.N"],
};

const EUROSTAT_BY_FRED: Record<string, EurostatRef[]> = {
  CP0000EZ19M086NEST: [
    { dataset: "prc_hicp_midx", filters: { geo: "EA", coicop: "CP00", unit: "I15" } },
    { dataset: "prc_hicp_midx", filters: { geo: "EA20", coicop: "CP00", unit: "I15" } },
  ],
  CLVMNACSCAB1GQEA19: [
    { dataset: "namq_10_gdp", filters: { geo: "EA", na_item: "B1GQ", unit: "CLV10_MEUR", s_adj: "SCA", freq: "Q" } },
    { dataset: "namq_10_gdp", filters: { geo: "EA", na_item: "B1GQ", unit: "CLV15_MEUR", s_adj: "SCA", freq: "Q" } },
  ],
};

/** Quota-free BLS flat files (small enough to pull on a serverless cold start). */
const BLS_FLAT_BY_FRED: Record<string, { url: string; seriesId: string }> = {
  CPIAUCSL: {
    url: "https://download.bls.gov/pub/time.series/cu/cu.data.1.AllItems",
    seriesId: "CUSR0000SA0",
  },
  PPIACO: {
    url: "https://download.bls.gov/pub/time.series/wp/wp.data.1.AllCommodities",
    seriesId: "WPU00000000",
  },
};

const ONS_BY_FRED: Record<string, string> = {
  GBRCPIALLMINMEI: "economy/inflationandpriceindices/timeseries/d7bt/mm23",
  LRHUTTTTGBM156S: "employmentandlabourmarket/peoplenotinwork/unemployment/timeseries/mgsx/lms",
  NGDPRSAXDCGBQ: "economy/grossdomesticproductgdp/timeseries/abmi/qna",
};

const WB_BY_FRED: Record<string, WorldBankRef> = {
  CPIAUCSL: { country: "US", indicator: WB_CPI_INDEX },
  CP0000EZ19M086NEST: { country: "XC", indicator: WB_CPI_INDEX },
  GBRCPIALLMINMEI: { country: "GB", indicator: WB_CPI_INDEX },
  JPNCPIALLMINMEI: { country: "JP", indicator: WB_CPI_INDEX },
  UNRATE: { country: "US", indicator: WB_UNEMPLOYMENT },
  LRHUTTTTEZM156S: { country: "XC", indicator: WB_UNEMPLOYMENT },
  LRHUTTTTGBM156S: { country: "GB", indicator: WB_UNEMPLOYMENT },
  LRHUTTTTJPM156S: { country: "JP", indicator: WB_UNEMPLOYMENT },
};

const TREASURY_BY_FRED: Record<string, string> = {
  DGS10: "BC_10YEAR",
  DGS2: "BC_2YEAR",
  DGS5: "BC_5YEAR",
  DGS30: "BC_30YEAR",
  DGS3MO: "BC_3MONTH",
};

type BlsRow = { year?: string; period?: string; value?: string };

type DbnomicsDoc = {
  period?: string[];
  period_start_day?: string[];
  value?: Array<number | null | string>;
};

type JsonStat = {
  id?: string[];
  size?: number[];
  dimension?: Record<string, { category?: { index?: Record<string, number> } }>;
  value?: Record<string, number> | number[];
};

type OnsRow = { date?: string; value?: string };
type OnsPayload = { months?: OnsRow[]; quarters?: OnsRow[]; years?: OnsRow[] };

const ONS_MONTHS: Record<string, string> = {
  JAN: "01",
  FEB: "02",
  MAR: "03",
  APR: "04",
  MAY: "05",
  JUN: "06",
  JUL: "07",
  AUG: "08",
  SEP: "09",
  OCT: "10",
  NOV: "11",
  DEC: "12",
};

function hostedOnVercel(): boolean {
  return Boolean(process.env.VERCEL);
}

const blsFileCache = new Map<string, { ts: number; text: string }>();
const BLS_FILE_TTL_MS = 60 * 60_000;

/** RFC4180-ish CSV split so ECB comments with commas do not shift OBS_VALUE. */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += c;
    }
  }
  out.push(cur);
  return out;
}

function sortPoints(points: SeriesPoint[]): SeriesPoint[] {
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

function requirePoints(points: SeriesPoint[], label: string): SeriesPoint[] {
  if (points.length === 0) throw new Error(`${label}: no observations`);
  return points;
}

/** BLS period codes (M08, Q01, A01) → ISO day. */
export function parseBlsObservations(rows: BlsRow[]): SeriesPoint[] {
  const points: SeriesPoint[] = [];
  for (const row of rows) {
    const value = Number(row.value);
    if (!Number.isFinite(value) || !row.year || !row.period) continue;
    const p = row.period;
    let date: string | null = null;
    if (/^M\d{2}$/.test(p)) date = `${row.year}-${p.slice(1)}-01`;
    else if (/^Q0[1-4]$/.test(p)) {
      date = `${row.year}-${String((Number(p.slice(2)) - 1) * 3 + 1).padStart(2, "0")}-01`;
    } else if (p === "A01") date = `${row.year}-01-01`;
    if (date) points.push({ date, value });
  }
  return sortPoints(points);
}

function parseFredCsv(csv: string, seriesId: string): SeriesPoint[] {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) throw new Error(`FRED: empty series ${seriesId}`);

  const points: SeriesPoint[] = [];
  for (let i = 1; i < lines.length; i++) {
    const [date, raw] = lines[i].split(",");
    if (!date || raw == null) continue;
    const trimmed = raw.trim();
    // FRED marks missing observations as "." or, for suspended releases such
    // as the October 2025 CPI, an empty field. Number("") is 0, so the blank
    // has to be rejected explicitly or it becomes a fake zero print.
    if (trimmed === "" || trimmed === ".") continue;
    const value = Number(trimmed);
    if (!Number.isFinite(value)) continue;
    points.push({ date: date.trim(), value });
  }
  return requirePoints(points, `FRED ${seriesId}`);
}

/** "2024-01" / "2024-Q1" / "2024-W05" / "2024" → ISO day. */
export function dbnomicsPeriodToIso(period: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(period)) return period;
  if (/^\d{4}-\d{2}$/.test(period)) return `${period}-01`;
  if (/^\d{4}$/.test(period)) return `${period}-01-01`;
  const q = /^(\d{4})-Q([1-4])$/.exec(period);
  if (q) return `${q[1]}-${String((Number(q[2]) - 1) * 3 + 1).padStart(2, "0")}-01`;
  const w = /^(\d{4})-W(\d{2})$/.exec(period);
  if (w) return isoWeekMonday(Number(w[1]), Number(w[2]));
  return null;
}

function isoWeekMonday(year: number, week: number): string {
  const jan4 = Date.UTC(year, 0, 4);
  const day = new Date(jan4).getUTCDay() || 7;
  const monday = new Date(jan4);
  monday.setUTCDate(monday.getUTCDate() - day + 1 + (week - 1) * 7);
  return monday.toISOString().slice(0, 10);
}

export function parseDbnomicsSeries(
  raw: { series?: { docs?: DbnomicsDoc[] } },
  label: string,
): SeriesPoint[] {
  const doc = raw.series?.docs?.[0];
  const days = doc?.period_start_day ?? [];
  const periods = doc?.period ?? [];
  const values = doc?.value ?? [];
  const n = Math.max(days.length, periods.length, values.length);
  const points: SeriesPoint[] = [];
  for (let i = 0; i < n; i++) {
    const rawValue = values[i];
    const value = typeof rawValue === "number" ? rawValue : Number(rawValue);
    if (!Number.isFinite(value)) continue;
    const date = days[i] || (periods[i] ? dbnomicsPeriodToIso(periods[i]) : null);
    if (date) points.push({ date, value });
  }
  return requirePoints(points, `DBnomics ${label}`);
}

export function parseEurostatJsonStat(raw: JsonStat, label: string): SeriesPoint[] {
  const timeIndex = raw.dimension?.time?.category?.index;
  if (!timeIndex) throw new Error(`Eurostat: no time dimension for ${label}`);
  const points: SeriesPoint[] = [];
  for (const [period, idx] of Object.entries(timeIndex)) {
    const rawValue = Array.isArray(raw.value) ? raw.value[idx] : raw.value?.[String(idx)] ?? raw.value?.[idx];
    if (typeof rawValue !== "number" || !Number.isFinite(rawValue)) continue;
    const date = dbnomicsPeriodToIso(period);
    if (date) points.push({ date, value: rawValue });
  }
  return requirePoints(sortPoints(points), `Eurostat ${label}`);
}

export function parseOnsTimeseries(raw: OnsPayload, label: string): SeriesPoint[] {
  const rows = (raw.months?.length ? raw.months : raw.quarters?.length ? raw.quarters : raw.years) ?? [];
  const points: SeriesPoint[] = [];
  for (const row of rows) {
    if (!row.date) continue;
    const value = Number(row.value);
    if (!Number.isFinite(value)) continue;
    const date = parseOnsDate(row.date);
    if (date) points.push({ date, value });
  }
  return requirePoints(sortPoints(points), `ONS ${label}`);
}

export function parseOnsDate(raw: string): string | null {
  const trimmed = raw.trim().toUpperCase();
  if (/^\d{4}$/.test(trimmed)) return `${trimmed}-01-01`;
  const month = /^(\d{4})\s+([A-Z]{3})$/.exec(trimmed);
  if (month && ONS_MONTHS[month[2]]) return `${month[1]}-${ONS_MONTHS[month[2]]}-01`;
  const quarter = /^(\d{4})\s+Q([1-4])$/.exec(trimmed);
  if (quarter) {
    return `${quarter[1]}-${String((Number(quarter[2]) - 1) * 3 + 1).padStart(2, "0")}-01`;
  }
  return dbnomicsPeriodToIso(raw);
}

export function parseOnsCsv(csv: string, label: string): SeriesPoint[] {
  const monthly: SeriesPoint[] = [];
  const quarterly: SeriesPoint[] = [];
  const annual: SeriesPoint[] = [];
  for (const line of csv.split(/\r?\n/)) {
    const cols = parseCsvLine(line);
    if (cols.length < 2) continue;
    const stamp = (cols[0] ?? "").trim().toUpperCase();
    const value = Number(cols[1]);
    const date = parseOnsDate(stamp);
    if (!date || !Number.isFinite(value)) continue;
    if (/^\d{4}\s+[A-Z]{3}$/.test(stamp)) monthly.push({ date, value });
    else if (/^\d{4}\s+Q[1-4]$/.test(stamp)) quarterly.push({ date, value });
    else if (/^\d{4}$/.test(stamp)) annual.push({ date, value });
  }
  const points = monthly.length >= 12 ? monthly : quarterly.length > 0 ? quarterly : annual;
  return requirePoints(sortPoints(points), `ONS ${label}`);
}

export function parseBlsFlatFile(text: string, seriesId: string): SeriesPoint[] {
  const wanted = seriesId.trim();
  const rows: BlsRow[] = [];
  for (const line of text.split(/\r?\n/).slice(1)) {
    const m = line.trim().match(/^(\S+)\s+(\d{4})\s+(M\d{2}|Q0[1-4]|A01)\s+(\S+)/);
    if (!m || m[1] !== wanted) continue;
    rows.push({ year: m[2], period: m[3], value: m[4] });
  }
  return parseBlsObservations(rows);
}

export function parseEcbCsvData(csv: string, label: string): SeriesPoint[] {
  const lines = csv.trim().split(/\r?\n/).filter((line) => line && !line.startsWith("#"));
  if (lines.length < 2) throw new Error(`ECB: empty series ${label}`);
  const header = parseCsvLine(lines[0]);
  const timeIdx = header.indexOf("TIME_PERIOD");
  const valueIdx = header.indexOf("OBS_VALUE");
  if (timeIdx < 0 || valueIdx < 0) throw new Error(`ECB: missing columns for ${label}`);
  const points: SeriesPoint[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const period = cols[timeIdx]?.trim();
    const value = Number(cols[valueIdx]);
    if (!period || !Number.isFinite(value)) continue;
    const date = dbnomicsPeriodToIso(period) ?? (period.length >= 10 ? period.slice(0, 10) : null);
    if (date) points.push({ date, value });
  }
  return requirePoints(sortPoints(points), `ECB ${label}`);
}

export function parseNyFedEffr(raw: {
  refRates?: { effectiveDate?: string; percentRate?: number }[];
}): SeriesPoint[] {
  const points: SeriesPoint[] = [];
  for (const row of raw.refRates ?? []) {
    const value = row.percentRate;
    const date = row.effectiveDate?.slice(0, 10);
    if (!date || typeof value !== "number" || !Number.isFinite(value)) continue;
    points.push({ date, value });
  }
  return requirePoints(sortPoints(points), "NY Fed EFFR");
}

function xmlField(block: string, tag: string): string | null {
  const open = new RegExp(`<d:${tag}(\\s[^>]*)?>`);
  const m = open.exec(block);
  if (!m) return null;
  if (/\bnull="true"/.test(m[1] ?? "")) return null;
  const start = m.index + m[0].length;
  const close = `</d:${tag}>`;
  const end = block.indexOf(close, start);
  if (end < 0) return null;
  const raw = block.slice(start, end).trim();
  return raw.length > 0 ? raw : null;
}

export function parseTreasuryTenorHistory(xml: string, tag: string): SeriesPoint[] {
  const blocks = xml.split(/<m:properties>/).slice(1);
  const points: SeriesPoint[] = [];
  for (const block of blocks) {
    const rawDate = xmlField(block, "NEW_DATE");
    const raw = xmlField(block, tag);
    if (!rawDate || raw == null) continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) continue;
    points.push({ date: rawDate.slice(0, 10), value });
  }
  return requirePoints(sortPoints(points), `Treasury ${tag}`);
}

async function fetchDbnomics(ref: DbnomicsRef): Promise<SeriesPoint[]> {
  const path = `${ref.provider}/${ref.dataset}/${encodeURIComponent(ref.series)}`;
  const raw = await fetchJson<{ series?: { docs?: DbnomicsDoc[] } }>(
    `${DBNOMICS_URL}/${path}?observations=1&metadata=false`,
    { timeoutMs: 15000 },
  );
  return parseDbnomicsSeries(raw, `${ref.provider}/${ref.dataset}/${ref.series}`);
}

async function fetchBlsSeries(seriesId: string): Promise<SeriesPoint[]> {
  const end = new Date().getUTCFullYear();
  const raw = await fetchJson<{
    status?: string;
    Results?: { series?: { data?: BlsRow[] }[] };
  }>("https://api.bls.gov/publicAPI/v2/timeseries/data/", {
    timeoutMs: 15000,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      seriesid: [seriesId],
      startyear: String(end - 9),
      endyear: String(end),
    }),
  });
  if (raw.status && raw.status !== "REQUEST_SUCCEEDED") {
    throw new Error(`BLS: ${raw.status} for ${seriesId}`);
  }
  return requirePoints(parseBlsObservations(raw.Results?.series?.[0]?.data ?? []), `BLS ${seriesId}`);
}

async function fetchBlsFlatSeries(url: string, seriesId: string): Promise<SeriesPoint[]> {
  const hit = blsFileCache.get(url);
  let text = hit && Date.now() - hit.ts < BLS_FILE_TTL_MS ? hit.text : undefined;
  if (!text) {
    text = await fetchText(url, { timeoutMs: 25000 });
    blsFileCache.set(url, { ts: Date.now(), text });
  }
  return requirePoints(parseBlsFlatFile(text, seriesId), `BLS file ${seriesId}`);
}

async function fetchYahooYield(symbol: string): Promise<SeriesPoint[]> {
  const { fetchYahooOhlc } = await import("./providers");
  const ohlc = await fetchYahooOhlc(symbol, "max");
  const points = (ohlc?.dates ?? []).flatMap((date, i) => {
    const value = ohlc?.closes[i];
    return typeof value === "number" && Number.isFinite(value) ? [{ date: date.slice(0, 10), value }] : [];
  });
  return requirePoints(points, `Yahoo ${symbol}`);
}

async function fetchEurostat(ref: EurostatRef): Promise<SeriesPoint[]> {
  const params = new URLSearchParams({ format: "JSON", ...ref.filters });
  const raw = await fetchJson<JsonStat>(`${EUROSTAT_URL}/${ref.dataset}?${params}`, { timeoutMs: 15000 });
  return parseEurostatJsonStat(raw, ref.dataset);
}

async function fetchOns(path: string): Promise<SeriesPoint[]> {
  try {
    const raw = await fetchJson<OnsPayload>(`https://www.ons.gov.uk/${path}/data`, { timeoutMs: 15000 });
    return parseOnsTimeseries(raw, path);
  } catch {
    const csv = await fetchText(`https://www.ons.gov.uk/generator?format=csv&uri=/${path}`, {
      timeoutMs: 15000,
    });
    return parseOnsCsv(csv, path);
  }
}

async function fetchEcbCsv(path: string): Promise<SeriesPoint[]> {
  const csv = await fetchText(`${ECB_CSV_URL}/${path}?format=csvdata`, { timeoutMs: 15000 });
  return parseEcbCsvData(csv, path);
}

async function fetchNyFedEffr(): Promise<SeriesPoint[]> {
  const start = new Date(Date.now() - 20 * 365.25 * 86400_000).toISOString().slice(0, 10);
  const raw = await fetchJson<{ refRates?: { effectiveDate?: string; percentRate?: number }[] }>(
    `${NYFED_EFFR_URL}?startDate=${start}`,
    { timeoutMs: 15000 },
  );
  return parseNyFedEffr(raw);
}

async function fetchTreasuryTenor(tag: string): Promise<SeriesPoint[]> {
  const yearNow = new Date().getUTCFullYear();
  const years = Array.from({ length: 12 }, (_, i) => yearNow - 11 + i);
  const chunks = await mapLimit(years, 3, async (year) => {
    try {
      const xml = await fetchText(`${TREASURY_YEAR_URL}${year}`, { timeoutMs: 12000 });
      return parseTreasuryTenorHistory(xml, tag);
    } catch {
      return [] as SeriesPoint[];
    }
  });
  const byDate = new Map<string, number>();
  for (const point of chunks.flat()) byDate.set(point.date, point.value);
  return requirePoints(
    [...byDate.entries()].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date)),
    `Treasury ${tag}`,
  );
}

/** One provider attempt, tagged with the name that served it on success. */
type SeriesAttempt = { source: string; run: () => Promise<SeriesPoint[]> };

function alternativesFor(seriesId: string): SeriesAttempt[] {
  const attempts: SeriesAttempt[] = [];
  const dbnomics = DBNOMICS_BY_FRED[seriesId];
  if (dbnomics) attempts.push({ source: "DBnomics", run: () => fetchDbnomics(dbnomics) });
  const flat = BLS_FLAT_BY_FRED[seriesId];
  if (flat) attempts.push({ source: "BLS", run: () => fetchBlsFlatSeries(flat.url, flat.seriesId) });
  for (const eurostat of EUROSTAT_BY_FRED[seriesId] ?? []) {
    attempts.push({ source: "Eurostat", run: () => fetchEurostat(eurostat) });
  }
  const ons = ONS_BY_FRED[seriesId];
  if (ons) attempts.push({ source: "ONS", run: () => fetchOns(ons) });
  for (const ecb of ECB_BY_FRED[seriesId] ?? []) {
    attempts.push({ source: "ECB", run: () => fetchEcbCsv(ecb) });
  }
  const yahoo = YAHOO_BY_FRED[seriesId];
  if (yahoo) attempts.push({ source: "Yahoo", run: () => fetchYahooYield(yahoo) });
  const treasury = TREASURY_BY_FRED[seriesId];
  if (treasury) attempts.push({ source: "Treasury", run: () => fetchTreasuryTenor(treasury) });
  if (seriesId === "FEDFUNDS") attempts.push({ source: "NY Fed", run: () => fetchNyFedEffr() });
  const bls = BLS_BY_FRED[seriesId];
  if (bls) attempts.push({ source: "BLS", run: () => fetchBlsSeries(bls) });
  const wb = WB_BY_FRED[seriesId];
  if (wb) attempts.push({ source: "World Bank", run: () => fetchWorldBankSeries(wb.country, wb.indicator) });
  return attempts;
}

/** True when a non-FRED stand-in is wired for this series. */
export function hasMacroFallback(seriesId: string): boolean {
  return alternativesFor(seriesId).length > 0;
}

/**
 * Provider that actually served each series' last successful fetch. Unlike
 * `hasMacroFallback` (which only says a stand-in *exists*), this records who
 * *responded* — on Vercel the stand-ins run before FRED, so most series no
 * longer come from FRED at all.
 */
const lastSource = new Map<string, string>();

/** The provider that served this series last, or null if never fetched. */
export function fredSource(seriesId: string): string | null {
  return lastSource.get(seriesId) ?? null;
}

async function fetchFredCsv(seriesId: string, timeoutMs: number): Promise<SeriesPoint[]> {
  const csv = await fetchText(`${CSV_URL}${encodeURIComponent(seriesId)}`, { timeoutMs });
  if (/^\s*</.test(csv) || /<!doctype/i.test(csv)) {
    throw new Error(`FRED: HTML/block page for ${seriesId}`);
  }
  return parseFredCsv(csv, seriesId);
}

/**
 * Raw series, oldest → newest. Missing observations (".") are dropped.
 *
 * On Vercel, DBnomics/BLS and other stand-ins run before FRED so a blocked
 * St. Louis egress cannot burn the function budget. Locally FRED stays first.
 */
export async function fetchFredSeries(seriesId: string): Promise<SeriesPoint[]> {
  const alts = alternativesFor(seriesId);
  const onVercel = hostedOnVercel();
  const fredTimeout = onVercel ? 2500 : alts.length > 0 ? 8000 : 15000;
  const fred: SeriesAttempt = {
    source: "FRED",
    run: () => fetchFredCsv(seriesId, fredTimeout),
  };
  const attempts = onVercel ? [...alts, fred] : [fred, ...alts];

  let lastErr: unknown;
  for (const attempt of attempts) {
    try {
      const points = await attempt.run();
      lastSource.set(seriesId, attempt.source);
      return points;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error(`No observations for ${seriesId} (FRED and stand-ins failed)`);
}

/**
 * Applies an indicator's display transform.
 *
 * Year-on-year comparisons are matched by *date*, not by counting back a fixed
 * number of observations: a suspended release leaves a hole in the series, and
 * an index-based step would silently compare the wrong months from that point
 * on. Points with no counterpart a year earlier are dropped.
 */
export function transformSeries(
  points: SeriesPoint[],
  transform: IndicatorMeta["transform"],
): SeriesPoint[] {
  if (!transform || transform === "level") return points;

  if (transform === "diff") {
    return points.slice(1).map((p, i) => ({ date: p.date, value: p.value - points[i].value }));
  }

  if (transform === "mom") {
    return points.slice(1).flatMap((p, i) => {
      const base = points[i].value;
      return base === 0 ? [] : [{ date: p.date, value: ((p.value - base) / base) * 100 }];
    });
  }

  const byDate = new Map(points.map((p) => [p.date, p.value]));
  return points.flatMap((p) => {
    const base = byDate.get(shiftYear(p.date)) ?? nearestYearAgo(points, p.date);
    if (base == null || base === 0) return [];
    return [{ date: p.date, value: ((p.value - base) / base) * 100 }];
  });
}

/** "2026-07-01" -> "2025-07-01". */
function shiftYear(date: string): string {
  const year = Number(date.slice(0, 4)) - 1;
  return `${year}${date.slice(4)}`;
}

/**
 * Fallback for series whose dates do not line up exactly a year apart (weekly
 * and daily frequencies): the observation closest to one year before, within a
 * three-week tolerance.
 */
function nearestYearAgo(points: SeriesPoint[], date: string): number | null {
  const target = Date.parse(shiftYear(date));
  if (Number.isNaN(target)) return null;
  const tolerance = 21 * 86400_000;
  let best: SeriesPoint | null = null;
  let bestGap = Infinity;
  for (const p of points) {
    const gap = Math.abs(Date.parse(p.date) - target);
    if (gap < bestGap) {
      bestGap = gap;
      best = p;
    }
  }
  return best && bestGap <= tolerance ? best.value : null;
}
