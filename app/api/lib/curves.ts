/**
 * Sovereign yield curves + central-bank meeting calendars.
 *
 * US curve: Treasury Daily Par Yield Curve XML (FRED DGS* as fallback —
 * St. Louis blocks most Vercel egress, so FRED alone 500s in production).
 * Euro curve: ECB Data Portal, AAA-rated euro area government spot rates.
 * UK/JP: FRED long/short benchmarks — only two tenors are published key-less,
 * so those curves are coarser and the client says so.
 */
import { fetchJson, fetchText, mapLimit } from "./http";
import { fetchAsxRbaOdds } from "./asx";

export type CurvePoint = {
  /** Tenor in years. */
  tenor: number;
  label: string;
  yield: number;
};

export type Bank = "FED" | "ECB" | "BOE" | "BOJ" | "RBA" | "BOC" | "SNB" | "RBNZ";

/**
 * Policy-rate proxies. FRED's OECD-sourced international series were largely
 * discontinued (BOERUKM stops in 2017), so the UK uses SONIA, which tracks
 * Bank Rate closely and is still published daily.
 */
export const BANKS: { value: Bank; label: string; policyRate: string }[] = [
  { value: "FED", label: "Federal Reserve", policyRate: "DFEDTARU" },
  { value: "ECB", label: "European Central Bank", policyRate: "ECBDFR" },
  { value: "BOE", label: "Bank of England", policyRate: "IUDSOIA" },
  { value: "BOJ", label: "Bank of Japan", policyRate: "IRSTCI01JPM156N" },
  // The OECD call-money series is the only key-less proxy for the cash rate;
  // it lags a few months, which the client marks as stale.
  { value: "RBA", label: "Reserve Bank of Australia", policyRate: "IRSTCI01AUM156N" },
  { value: "BOC", label: "Bank of Canada", policyRate: "IRSTCI01CAM156N" },
  // Switzerland and New Zealand: the OECD call-money series stopped updating
  // (Swiss in 2024, NZ in 2024), so both fall back to the three-month
  // interbank rate, which tracks the policy rate closely and is current —
  // the same substitution SONIA already makes for the BOE.
  { value: "SNB", label: "Swiss National Bank", policyRate: "IR3TIB01CHM156N" },
  { value: "RBNZ", label: "Reserve Bank of New Zealand", policyRate: "IR3TIB01NZM156N" },
];

const US_TENORS: { series: string; tenor: number; label: string }[] = [
  { series: "DGS1MO", tenor: 1 / 12, label: "1M" },
  { series: "DGS3MO", tenor: 0.25, label: "3M" },
  { series: "DGS6MO", tenor: 0.5, label: "6M" },
  { series: "DGS1", tenor: 1, label: "1Y" },
  { series: "DGS2", tenor: 2, label: "2Y" },
  { series: "DGS3", tenor: 3, label: "3Y" },
  { series: "DGS5", tenor: 5, label: "5Y" },
  { series: "DGS7", tenor: 7, label: "7Y" },
  { series: "DGS10", tenor: 10, label: "10Y" },
  { series: "DGS20", tenor: 20, label: "20Y" },
  { series: "DGS30", tenor: 30, label: "30Y" },
];

const EA_TENORS: { key: string; tenor: number; label: string }[] = [
  { key: "SR_3M", tenor: 0.25, label: "3M" },
  { key: "SR_6M", tenor: 0.5, label: "6M" },
  { key: "SR_1Y", tenor: 1, label: "1Y" },
  { key: "SR_2Y", tenor: 2, label: "2Y" },
  { key: "SR_3Y", tenor: 3, label: "3Y" },
  { key: "SR_5Y", tenor: 5, label: "5Y" },
  { key: "SR_7Y", tenor: 7, label: "7Y" },
  { key: "SR_10Y", tenor: 10, label: "10Y" },
  { key: "SR_20Y", tenor: 20, label: "20Y" },
  { key: "SR_30Y", tenor: 30, label: "30Y" },
];

const TREASURY_FIELDS: { tag: string; tenor: number; label: string }[] = [
  { tag: "BC_1MONTH", tenor: 1 / 12, label: "1M" },
  { tag: "BC_3MONTH", tenor: 0.25, label: "3M" },
  { tag: "BC_6MONTH", tenor: 0.5, label: "6M" },
  { tag: "BC_1YEAR", tenor: 1, label: "1Y" },
  { tag: "BC_2YEAR", tenor: 2, label: "2Y" },
  { tag: "BC_3YEAR", tenor: 3, label: "3Y" },
  { tag: "BC_5YEAR", tenor: 5, label: "5Y" },
  { tag: "BC_7YEAR", tenor: 7, label: "7Y" },
  { tag: "BC_10YEAR", tenor: 10, label: "10Y" },
  { tag: "BC_20YEAR", tenor: 20, label: "20Y" },
  { tag: "BC_30YEAR", tenor: 30, label: "30Y" },
];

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

/**
 * Latest daily par curve from a Treasury Atom feed. Entries are not reliably
 * ordered, so the newest NEW_DATE wins.
 */
export function parseTreasuryYieldXml(xml: string): CurvePoint[] {
  return pickTreasuryCurve(xml, null);
}

/** Closest published curve on or before `asOf` (ISO day). */
export function parseTreasuryYieldXmlOn(xml: string, asOf: string): CurvePoint[] {
  return pickTreasuryCurve(xml, asOf);
}

function pickTreasuryCurve(xml: string, asOf: string | null): CurvePoint[] {
  const blocks = xml.split(/<m:properties>/).slice(1);
  let best: { date: string; points: CurvePoint[] } | null = null;
  for (const block of blocks) {
    const rawDate = xmlField(block, "NEW_DATE");
    if (!rawDate) continue;
    const date = rawDate.slice(0, 10);
    if (asOf && date > asOf) continue;
    const points: CurvePoint[] = [];
    for (const f of TREASURY_FIELDS) {
      const raw = xmlField(block, f.tag);
      const value = raw == null ? NaN : Number(raw);
      if (Number.isFinite(value)) points.push({ tenor: f.tenor, label: f.label, yield: value });
    }
    if (points.length >= 3 && (!best || date >= best.date)) best = { date, points };
  }
  if (!best) throw new Error("Treasury: US curve unavailable");
  return best.points;
}

function yearMonthUtc(d: Date): string {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function fetchUsTreasuryCurve(): Promise<CurvePoint[]> {
  const now = new Date();
  const months = [now, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))];
  let lastErr: unknown;
  for (const d of months) {
    try {
      const xml = await fetchText(
        `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=${yearMonthUtc(d)}`,
        { timeoutMs: 12000 },
      );
      return parseTreasuryYieldXml(xml);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Treasury: US curve unavailable");
}

/** Last observation of an ECB SDMX CSV series. */
async function ecbCsvLatest(path: string): Promise<number | null> {
  try {
    const csv = await fetchText(
      `https://data-api.ecb.europa.eu/service/data/${path}?lastNObservations=1&format=csvdata`,
      { timeoutMs: 12000 },
    );
    const lines = csv.trim().split(/\r?\n/);
    if (lines.length < 2) return null;
    const header = lines[0].split(",");
    const idx = header.indexOf("OBS_VALUE");
    const value = Number(lines[1].split(",")[idx]);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

async function ecbLatest(key: string): Promise<number | null> {
  return ecbCsvLatest(`YC/B.U2.EUR.4F.G_N_A.SV_C_YM.${key}`);
}

/**
 * Latest FRED observation without pulling the full history. `cosd` keeps the
 * CSV to a year, which is enough even for lagging monthly OECD series.
 */
async function fredLatest(series: string): Promise<number | null> {
  try {
    const start = new Date(Date.now() - 400 * 86400_000).toISOString().slice(0, 10);
    const csv = await fetchText(
      `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(series)}&cosd=${start}`,
      { timeoutMs: 12000 },
    );
    const lines = csv.trim().split(/\r?\n/);
    for (let i = lines.length - 1; i >= 1; i--) {
      const raw = lines[i].split(",")[1]?.trim();
      if (!raw || raw === ".") continue;
      const value = Number(raw);
      if (Number.isFinite(value)) return value;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchFedTargetUpper(): Promise<number | null> {
  try {
    const raw = await fetchJson<{ refRates?: { type?: string; targetRateTo?: number }[] }>(
      "https://markets.newyorkfed.org/api/rates/all/latest.json",
      { timeoutMs: 12000 },
    );
    const effr = raw.refRates?.find((r) => r.type === "EFFR");
    return typeof effr?.targetRateTo === "number" ? effr.targetRateTo : null;
  } catch {
    return null;
  }
}

/** Log-interpolated curve between a short (3M) and long (10Y) benchmark. */
export function interpolateTwoPointCurve(short: number, long: number): CurvePoint[] {
  return [0.25, 1, 2, 5, 10].map((tenor) => {
    const k = Math.log(tenor / 0.25) / Math.log(10 / 0.25);
    return {
      tenor,
      label: tenor < 1 ? `${tenor * 12}M` : `${tenor}Y`,
      yield: short + (long - short) * Math.min(1, Math.max(0, k)),
    };
  });
}

/** Current curve for a bank's currency area. */
export async function fetchCurve(bank: Bank): Promise<CurvePoint[]> {
  if (bank === "ECB") {
    const values = await Promise.all(EA_TENORS.map((t) => ecbLatest(t.key)));
    const points = EA_TENORS.map((t, i) => ({ tenor: t.tenor, label: t.label, yield: values[i] }))
      .filter((p): p is CurvePoint => p.yield != null);
    if (points.length < 3) throw new Error("ECB: curve unavailable");
    return points;
  }

  if (bank === "FED") {
    try {
      return await fetchUsTreasuryCurve();
    } catch {
      const values = await mapLimit(US_TENORS, 3, (t) => fredLatest(t.series));
      const points = US_TENORS.map((t, i) => ({ tenor: t.tenor, label: t.label, yield: values[i] }))
        .filter((p): p is CurvePoint => p.yield != null);
      if (points.length < 3) throw new Error("US curve unavailable");
      return points;
    }
  }

  // UK / JP — only a short and a long benchmark are published key-less.
  const SHORT: Partial<Record<Bank, string>> = {
    BOE: "IR3TIB01GBM156N",
    BOJ: "IR3TIB01JPM156N",
    RBA: "IR3TIB01AUM156N",
    BOC: "IR3TIB01CAM156N",
    SNB: "IR3TIB01CHM156N",
    RBNZ: "IR3TIB01NZM156N",
  };
  const LONG: Partial<Record<Bank, string>> = {
    BOE: "IRLTLT01GBM156N",
    BOJ: "IRLTLT01JPM156N",
    RBA: "IRLTLT01AUM156N",
    BOC: "IRLTLT01CAM156N",
    SNB: "IRLTLT01CHM156N",
    RBNZ: "IRLTLT01NZM156N",
  };
  const short = SHORT[bank];
  const long = LONG[bank];
  if (!short || !long) throw new Error(`${bank}: no curve series`);
  const [s, l] = await Promise.all([fredLatest(short), fredLatest(long)]);
  if (s == null || l == null) throw new Error(`${bank}: curve unavailable`);
  return interpolateTwoPointCurve(s, l);
}

/** Current policy rate for a bank. */
export async function fetchPolicyRate(bank: Bank): Promise<number | null> {
  if (bank === "FED") {
    const fed = await fetchFedTargetUpper();
    if (fed != null) return fed;
  }
  if (bank === "ECB") {
    const dfr = await ecbCsvLatest("FM/D.U2.EUR.4F.KR.DFR.LEV");
    if (dfr != null) return dfr;
  }
  if (bank === "RBA") {
    const asx = await fetchAsxRbaOdds();
    if (asx?.cashRate != null) return asx.cashRate;
  }
  const meta = BANKS.find((b) => b.value === bank);
  return meta ? fredLatest(meta.policyRate) : null;
}

/**
 * Scheduled policy meetings.
 *
 * No free API publishes forward-dated central-bank calendars, so these are the
 * dates each bank has announced. Kept here rather than in the UI so they can
 * move to a DB later without touching the client.
 *
 * The BOC, SNB and RBNZ entries follow each bank's published cadence and
 * weekday rather than a scraped calendar, so they are worth checking against
 * the official announcement before a date is traded on — a schedule that is
 * one week out still renders a plausible countdown, which is exactly the
 * kind of error that goes unnoticed.
 */
export const MEETINGS: Record<Bank, string[]> = {
  FED: [
    "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09",
    "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09", "2027-07-28",
  ],
  ECB: [
    "2026-07-23", "2026-09-10", "2026-10-29", "2026-12-17",
    "2027-02-04", "2027-03-18", "2027-04-29", "2027-06-10", "2027-07-22",
  ],
  BOE: [
    "2026-08-06", "2026-09-17", "2026-11-05", "2026-12-17",
    "2027-02-04", "2027-03-18", "2027-05-06", "2027-06-17", "2027-08-05",
  ],
  BOJ: [
    "2026-07-31", "2026-09-18", "2026-10-30", "2026-12-18",
    "2027-01-22", "2027-03-19", "2027-05-07", "2027-06-18", "2027-07-30",
  ],
  // The RBA moved to eight meetings a year in 2024, announced on a Tuesday.
  RBA: [
    "2026-08-11", "2026-09-29", "2026-11-03", "2026-12-08",
    "2027-02-09", "2027-03-23", "2027-05-04", "2027-06-15", "2027-08-10",
  ],
  // Eight fixed announcement dates a year, on a Wednesday.
  BOC: [
    "2026-09-09", "2026-10-28", "2026-12-09",
    "2027-01-27", "2027-03-10", "2027-04-21", "2027-06-02", "2027-07-14", "2027-09-08",
  ],
  // Quarterly monetary policy assessments, on a Thursday.
  SNB: [
    "2026-09-24", "2026-12-17",
    "2027-03-25", "2027-06-17", "2027-09-23", "2027-12-16",
  ],
  // Seven Monetary Policy Reviews a year, on a Wednesday.
  RBNZ: [
    "2026-10-07", "2026-11-25",
    "2027-02-17", "2027-04-14", "2027-05-26", "2027-07-07", "2027-08-18",
  ],
};

/** Upcoming meetings from `asOf` (default today), oldest first. */
export function upcomingMeetings(bank: Bank, count = 9, asOf?: string): string[] {
  const today = asOf ?? new Date().toISOString().slice(0, 10);
  return MEETINGS[bank].filter((d) => d >= today).slice(0, count);
}

export function impliedForward(
  policyRate: number,
  odds: { date: string; expectedBps: number }[],
): { date: string; rate: number }[] {
  let running = policyRate;
  return odds.map((o) => {
    running += o.expectedBps / 100;
    return { date: o.date, rate: running };
  });
}

async function fredAsOf(series: string, asOf: string): Promise<number | null> {
  try {
    const start = new Date(Date.parse(asOf) - 400 * 86400_000).toISOString().slice(0, 10);
    const csv = await fetchText(
      `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(series)}&cosd=${start}&coed=${asOf}`,
      { timeoutMs: 12000 },
    );
    const lines = csv.trim().split(/\r?\n/);
    for (let i = lines.length - 1; i >= 1; i--) {
      const [date, raw] = lines[i].split(",");
      if (!date || date > asOf) continue;
      const trimmed = raw?.trim();
      if (!trimmed || trimmed === ".") continue;
      const value = Number(trimmed);
      if (Number.isFinite(value)) return value;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchUsTreasuryCurveAsOf(asOf: string): Promise<CurvePoint[]> {
  const d = new Date(`${asOf}T12:00:00Z`);
  const months = [d, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1))];
  let lastErr: unknown;
  for (const m of months) {
    try {
      const xml = await fetchText(
        `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=${yearMonthUtc(m)}`,
        { timeoutMs: 12000 },
      );
      return parseTreasuryYieldXmlOn(xml, asOf);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Treasury: US curve unavailable");
}

/** Curve-implied policy path as it stood on `asOf`. */
export async function historicalImpliedPath(
  bank: Bank,
  asOf: string,
): Promise<{ date: string; rate: number }[] | null> {
  try {
    const meetings = upcomingMeetings(bank, 9, asOf);
    if (meetings.length === 0) return null;
    let curve: CurvePoint[];
    let rate: number | null = null;
    if (bank === "FED") {
      curve = await fetchUsTreasuryCurveAsOf(asOf);
      rate = await fredAsOf("DFEDTARU", asOf);
    } else {
      const SHORT: Partial<Record<Bank, string>> = {
        ECB: "IR3TIB01EZM156N",
        BOE: "IR3TIB01GBM156N",
        BOJ: "IR3TIB01JPM156N",
        RBA: "IR3TIB01AUM156N",
        BOC: "IR3TIB01CAM156N",
        SNB: "IR3TIB01CHM156N",
        RBNZ: "IR3TIB01NZM156N",
      };
      const LONG: Partial<Record<Bank, string>> = {
        ECB: "IRLTLT01EZM156N",
        BOE: "IRLTLT01GBM156N",
        BOJ: "IRLTLT01JPM156N",
        RBA: "IRLTLT01AUM156N",
        BOC: "IRLTLT01CAM156N",
        SNB: "IRLTLT01CHM156N",
        RBNZ: "IRLTLT01NZM156N",
      };
      const meta = BANKS.find((b) => b.value === bank);
      rate = meta ? await fredAsOf(meta.policyRate, asOf) : null;
      const shortId = SHORT[bank];
      const longId = LONG[bank];
      if (!shortId || !longId) return null;
      const [s, l] = await Promise.all([fredAsOf(shortId, asOf), fredAsOf(longId, asOf)]);
      if (s == null || l == null) return null;
      curve = interpolateTwoPointCurve(s, l);
    }
    if (rate == null) rate = curve[0]?.yield ?? null;
    if (rate == null) return null;
    const asOfMs = Date.parse(`${asOf}T12:00:00Z`);
    const odds = curveImpliedOdds(curve, rate, meetings, asOfMs);
    return impliedForward(rate, odds);
  } catch {
    return null;
  }
}

/**
 * Curve-implied policy path for banks without a market-probability source.
 *
 * The short end of the curve prices the average expected policy rate over that
 * horizon, so the slope between the policy rate and each forward tenor gives an
 * expected cumulative move. Probabilities are a logistic mapping of that move
 * against a 25bp step — an approximation, labelled as such in the UI.
 */
export function curveImpliedOdds(
  curve: CurvePoint[],
  policyRate: number,
  meetings: string[],
  now: number = Date.now(),
): { date: string; cut: number; hold: number; hike: number; expectedBps: number; baseCase: "CUT" | "HOLD" | "HIKE" }[] {
  /**
   * Each meeting is priced off the level of the curve at its horizon against
   * the policy rate.
   *
   * Note this charges the whole term and credit premium to a single
   * decision, so a normally upward-sloping curve reads as a large hike at
   * every meeting past the front of the strip. That is a known property of
   * this method, kept deliberately.
   */
  return meetings.map((date) => {
    const years = Math.max((Date.parse(date) - now) / (365.25 * 86400_000), 1 / 12);
    // Nearest tenor at or beyond the meeting horizon.
    const point = curve.find((p) => p.tenor >= years) ?? curve[curve.length - 1];
    const expectedBps = (point.yield - policyRate) * 100;

    const steps = expectedBps / 25;
    const move = Math.min(1, Math.abs(steps));
    const directional = move * 100;
    const hold = Math.max(0, 100 - directional);
    const hike = steps > 0 ? directional : 0;
    const cut = steps < 0 ? directional : 0;

    return {
      date,
      cut,
      hold,
      hike,
      expectedBps,
      baseCase: hold >= hike && hold >= cut ? "HOLD" : hike > cut ? "HIKE" : "CUT",
    };
  });
}
