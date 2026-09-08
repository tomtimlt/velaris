/**
 * FRED (St. Louis Fed) via the public CSV download — no API key required.
 *
 * `fredgraph.csv?id=SERIES` returns the full history of any series, which is
 * what the Macro Data library needs. The keyed JSON API is deliberately not
 * used so the app stays key-less.
 */
import { fetchText } from "./http";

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

/** Raw series, oldest → newest. Missing observations (".") are dropped. */
export async function fetchFredSeries(seriesId: string): Promise<SeriesPoint[]> {
  const csv = await fetchText(`${CSV_URL}${encodeURIComponent(seriesId)}`, { timeoutMs: 20000 });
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
  if (points.length === 0) throw new Error(`FRED: no observations for ${seriesId}`);
  return points;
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
