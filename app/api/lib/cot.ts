/**
 * CFTC Commitments of Traders — Legacy Futures-Only report via the public
 * Socrata endpoint (no key required).
 *
 * Dataset 6dca-aqww publishes weekly, Friday afternoon, for the Tuesday close.
 * Non-commercial (speculative) long/short open interest is what the
 * positioning pages care about.
 */
import { fetchJson } from "./http";

const ENDPOINT = "https://publicreporting.cftc.gov/resource/6dca-aqww.json";

/**
 * Display key -> exact contract name in the report.
 *
 * Verified against the 2026-08-11 report. Names are matched exactly because
 * near-duplicates exist (MICRO GOLD vs GOLD, DJIA x $5 vs DJIA Consolidated)
 * and picking the wrong one silently halves the numbers.
 */
export type CotClass = "forex" | "metals" | "energy" | "index" | "crypto";

export const COT_CLASSES: CotClass[] = ["forex", "metals", "energy", "index", "crypto"];

export const COT_CLASS_LABEL: Record<CotClass, string> = {
  forex: "FOREX",
  metals: "METALS",
  energy: "ENERGY",
  index: "INDEX",
  crypto: "CRYPTO",
};

export type CotContractMeta = {
  cftc: string;
  klass: CotClass;
  label: string;
};

/** Display key -> CFTC name, class and long label. */
export const COT_CATALOG: Record<string, CotContractMeta> = {
  EUR: { cftc: "EURO FX - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "Euro FX" },
  JPY: { cftc: "JAPANESE YEN - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "Japanese Yen" },
  GBP: { cftc: "BRITISH POUND - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "British Pound" },
  CHF: { cftc: "SWISS FRANC - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "Swiss Franc" },
  CAD: { cftc: "CANADIAN DOLLAR - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "Canadian Dollar" },
  AUD: { cftc: "AUSTRALIAN DOLLAR - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "Australian Dollar" },
  NZD: { cftc: "NZ DOLLAR - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "NZ Dollar" },
  MXN: { cftc: "MEXICAN PESO - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "Mexican Peso" },
  BRL: { cftc: "BRAZILIAN REAL - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "Brazilian Real" },
  ZAR: { cftc: "SO AFRICAN RAND - CHICAGO MERCANTILE EXCHANGE", klass: "forex", label: "SA Rand" },
  GOLD: { cftc: "GOLD - COMMODITY EXCHANGE INC.", klass: "metals", label: "Gold" },
  SILVER: { cftc: "SILVER - COMMODITY EXCHANGE INC.", klass: "metals", label: "Silver" },
  COPPER: { cftc: "COPPER- #1 - COMMODITY EXCHANGE INC.", klass: "metals", label: "Copper" },
  PLATINUM: { cftc: "PLATINUM - NEW YORK MERCANTILE EXCHANGE", klass: "metals", label: "Platinum" },
  WTI: { cftc: "WTI FINANCIAL CRUDE OIL - NEW YORK MERCANTILE EXCHANGE", klass: "energy", label: "WTI Crude" },
  NATGAS: { cftc: "NATURAL GAS - NEW YORK MERCANTILE EXCHANGE", klass: "energy", label: "Natural Gas" },
  SPX: { cftc: "E-MINI S&P 500 - CHICAGO MERCANTILE EXCHANGE", klass: "index", label: "E-mini S&P 500" },
  NDX: { cftc: "NASDAQ MINI - CHICAGO MERCANTILE EXCHANGE", klass: "index", label: "Nasdaq Mini" },
  DJI: { cftc: "DJIA x $5 - CHICAGO BOARD OF TRADE", klass: "index", label: "Dow Jones" },
  BTC: { cftc: "BITCOIN - CHICAGO MERCANTILE EXCHANGE", klass: "crypto", label: "Bitcoin" },
  ETH: { cftc: "ETHER CASH SETTLED - CHICAGO MERCANTILE EXCHANGE", klass: "crypto", label: "Ether" },
};

/** Display key -> exact contract name in the report (legacy consumers). */
export const COT_CONTRACTS: Record<string, string> = Object.fromEntries(
  Object.entries(COT_CATALOG).map(([key, m]) => [key, m.cftc]),
);

/** Currencies that make up the derived USD leg. */
const USD_BASKET = ["EUR", "JPY", "GBP", "CHF", "CAD", "AUD", "NZD"] as const;

export type CotPoint = {
  /** Report date, ISO day. */
  date: string;
  long: number;
  short: number;
  openInterest: number;
  /** Long share of speculative positioning, 0-100. */
  longPct: number;
};

export type CotSeries = {
  key: string;
  contract: string;
  points: CotPoint[];
};

type Row = {
  market_and_exchange_names: string;
  report_date_as_yyyy_mm_dd: string;
  noncomm_positions_long_all: string;
  noncomm_positions_short_all: string;
  open_interest_all: string;
};

function num(v: string | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function toPoint(r: Row): CotPoint {
  const long = num(r.noncomm_positions_long_all);
  const short = num(r.noncomm_positions_short_all);
  const total = long + short;
  return {
    date: r.report_date_as_yyyy_mm_dd.slice(0, 10),
    long,
    short,
    openInterest: num(r.open_interest_all),
    longPct: total > 0 ? (long / total) * 100 : 50,
  };
}

/**
 * Weekly history for the given display keys.
 *
 * One request pulls every requested contract at once; Socrata's `in(...)`
 * filter keeps this to a single round trip regardless of how many keys.
 */
export async function fetchCotHistory(keys: string[], weeks = 52): Promise<CotSeries[]> {
  const wanted = keys.filter((k) => k in COT_CONTRACTS && k !== "USD");
  if (wanted.length === 0) return [];

  const names = wanted.map((k) => `'${COT_CONTRACTS[k].replace(/'/g, "''")}'`).join(",");
  const params = new URLSearchParams({
    $select:
      "market_and_exchange_names,report_date_as_yyyy_mm_dd,noncomm_positions_long_all,noncomm_positions_short_all,open_interest_all",
    $where: `market_and_exchange_names in(${names})`,
    $order: "report_date_as_yyyy_mm_dd DESC",
    $limit: String(weeks * wanted.length + wanted.length),
  });

  const rows = await fetchJson<Row[]>(`${ENDPOINT}?${params}`, { timeoutMs: 20000 });
  if (rows.length === 0) throw new Error("CFTC: empty COT response");

  const byContract = new Map<string, CotPoint[]>();
  for (const r of rows) {
    const list = byContract.get(r.market_and_exchange_names) ?? [];
    list.push(toPoint(r));
    byContract.set(r.market_and_exchange_names, list);
  }

  return wanted
    .map((key) => {
      const contract = COT_CONTRACTS[key];
      const points = (byContract.get(contract) ?? [])
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date));
      return { key, contract, points };
    })
    .filter((s) => s.points.length > 0);
}

/**
 * USD positioning derived from the other G10 legs.
 *
 * The dollar index contract is not in the legacy futures-only report, so the
 * dollar leg is the inverse of the aggregate speculative stance in the
 * currencies quoted against it. Weighted by each contract's open interest so a
 * thin cross does not swing the result.
 */
export function deriveUsdSeries(series: CotSeries[]): CotSeries | null {
  const legs = series.filter((s) => (USD_BASKET as readonly string[]).includes(s.key));
  if (legs.length === 0) return null;

  const dates = [...new Set(legs.flatMap((s) => s.points.map((p) => p.date)))].sort();
  const points: CotPoint[] = [];

  for (const date of dates) {
    let weighted = 0;
    let weight = 0;
    let long = 0;
    let short = 0;
    for (const leg of legs) {
      const p = leg.points.find((x) => x.date === date);
      if (!p) continue;
      const w = p.long + p.short;
      // Long a foreign currency is short the dollar, hence the inversion.
      weighted += (100 - p.longPct) * w;
      weight += w;
      long += p.short;
      short += p.long;
    }
    if (weight === 0) continue;
    points.push({
      date,
      long,
      short,
      openInterest: weight,
      longPct: weighted / weight,
    });
  }

  return points.length > 0 ? { key: "USD", contract: "Derived from G10 legs", points } : null;
}

/** Every key the positioning pages can offer, including the derived dollar. */
export const COT_KEYS = ["USD", ...Object.keys(COT_CONTRACTS)];
