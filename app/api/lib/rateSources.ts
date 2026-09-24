/**
 * Policy rates and yield curves for the eight banks on Interest Rates.
 *
 * Every source is key-less and was checked from Vercel's iad1 egress, which is
 * the constraint that matters: FRED (the previous source for six of the eight
 * banks) drops Vercel connections, and the OECD SDMX API times out there.
 *
 * Each loader returns ~6 weeks of daily history so the router can rebuild the
 * curve for today, a week ago and a month ago from one fetch.
 *
 *   FED   NY Fed EFFR target range           · US Treasury par curve
 *   ECB   ECB deposit facility rate          · ECB AAA euro-area spot curve
 *   BOE   BoE Bank Rate (IADB)               · BoE SONIA OIS spot curve
 *   BOJ   BIS policy rate                    · Japan MOF JGB curve
 *   RBA   RBA cash rate target (F1)          · RBA bank bills (F1) + AGS (F2)
 *   BOC   BoC target overnight rate (Valet)  · BoC T-bills + benchmark bonds
 *   SNB   SNB policy rate (data portal)      · SNB Confederation spot curve
 *   RBNZ  BIS policy rate                    · NZ government yields, TradingView
 *
 * RBNZ is the exception: rbnz.govt.nz sits behind a Cloudflare JavaScript
 * challenge that no server can pass, so its curve comes from TradingView's
 * public scanner — the same unofficial-but-key-less family as the economic
 * calendar. The BIS mirrors every bank's official rate and backs up each
 * bank's own series.
 */
import { cached, fetchBuffer, fetchJson, fetchText } from "./http";
import { fetchAsxRbaOdds } from "./asx";
import { excelSerialToIso, readSheet, unzip, type Cell } from "./xlsx";
import type { Bank } from "./curves";

/** One dated observation. */
export type Obs = { date: string; value: number };

export type TenorSeries = { tenor: number; label: string; obs: Obs[] };

export type RatesHistory = {
  /** Official policy rate, oldest first. */
  policy: Obs[];
  /** One series per curve tenor, shortest first. */
  tenors: TenorSeries[];
  /** Who publishes the curve, shown next to it. */
  curveSource: string;
};

const HOUR = 3_600_000;

// ---------- shared parsing ----------

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

/** "23-Sep-2026" (RBA) or "23 Sep 2026" (BoE) → ISO day. */
export function parseDayMonthYear(raw: string): string | null {
  const m = /^(\d{1,2})[- ]([A-Za-z]{3})[- ](\d{4})$/.exec(raw.trim());
  const month = m ? MONTHS[m[2].toLowerCase()] : undefined;
  return m && month ? `${m[3]}-${month}-${m[1].padStart(2, "0")}` : null;
}

function num(raw: string | undefined): number | null {
  const s = raw?.trim().replace(/^"|"$/g, "");
  // Empty cells must not become 0 — Number("") is 0.
  if (!s || s === "." || s === "-") return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

function push(map: Map<string, Obs[]>, key: string, date: string, value: number | null) {
  if (value == null) return;
  const list = map.get(key) ?? [];
  list.push({ date, value });
  map.set(key, list);
}

function sortObs(list: Obs[]): Obs[] {
  const byDate = new Map(list.map((o) => [o.date, o]));
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * The last few months of an archive, as a plain object for the cache. Only
 * the tail is ever read, and the archives go back decades.
 */
function recentOnly(series: Map<string, Obs[]>): Record<string, Obs[]> {
  const cutoff = new Date(Date.now() - 120 * 86400_000).toISOString().slice(0, 10);
  return Object.fromEntries([...series].map(([k, obs]) => [k, obs.filter((o) => o.date >= cutoff)]));
}

function tenorsFrom(
  series: Map<string, Obs[]>,
  spec: { key: string; tenor: number; label: string }[],
): TenorSeries[] {
  return spec
    .map((s) => ({ tenor: s.tenor, label: s.label, obs: sortObs(series.get(s.key) ?? []) }))
    .filter((t) => t.obs.length > 0);
}

/**
 * SDMX-CSV (ECB, BIS) with `detail=dataonly`: one row per observation, series
 * told apart by `keyColumn`.
 */
export function parseSdmxCsv(csv: string, keyColumn: string): Map<string, Obs[]> {
  const lines = csv.trim().split(/\r?\n/);
  const header = lines[0]?.split(",") ?? [];
  const k = header.indexOf(keyColumn);
  const d = header.indexOf("TIME_PERIOD");
  const v = header.indexOf("OBS_VALUE");
  const out = new Map<string, Obs[]>();
  if (k < 0 || d < 0 || v < 0) return out;
  for (const line of lines.slice(1)) {
    const cols = line.split(",");
    push(out, cols[k], cols[d], num(cols[v]));
  }
  return out;
}

// ---------- BIS (policy rates for every bank) ----------

const BIS_AREA: Record<Bank, string> = {
  FED: "US", ECB: "XM", BOE: "GB", BOJ: "JP", RBA: "AU", BOC: "CA", SNB: "CH", RBNZ: "NZ",
};

/**
 * BIS central bank policy rates. Mirrors each bank's own announcement with a
 * few days' lag. The Fed is published as the middle of its 25bp range, so it
 * is moved to the upper bound the rest of the page uses.
 */
async function fetchBisPolicy(bank: Bank, from: string): Promise<Obs[]> {
  const area = BIS_AREA[bank];
  const csv = await fetchText(
    `https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.${area}?startPeriod=${from}&format=csv&detail=dataonly`,
    { timeoutMs: 15000 },
  );
  const obs = sortObs(parseSdmxCsv(csv, "REF_AREA").get(area) ?? []);
  return bank === "FED" ? obs.map((o) => ({ ...o, value: o.value + 0.125 })) : obs;
}

/** A bank's own policy series, else the BIS copy, else nothing. */
async function policyWithFallback(bank: Bank, from: string, own: () => Promise<Obs[]>): Promise<Obs[]> {
  const primary = await own().catch(() => [] as Obs[]);
  if (primary.length > 0) return primary;
  return fetchBisPolicy(bank, from).catch(() => [] as Obs[]);
}

// ---------- FED ----------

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
  const end = block.indexOf(`</d:${tag}>`, start);
  if (end < 0) return null;
  const raw = block.slice(start, end).trim();
  return raw.length > 0 ? raw : null;
}

/** Every daily par curve in a Treasury Atom feed, keyed by field tag. */
export function parseTreasuryYieldXml(xml: string): Map<string, Obs[]> {
  const out = new Map<string, Obs[]>();
  for (const block of xml.split(/<m:properties>/).slice(1)) {
    const date = xmlField(block, "NEW_DATE")?.slice(0, 10);
    if (!date) continue;
    for (const f of TREASURY_FIELDS) push(out, f.tag, date, num(xmlField(block, f.tag) ?? undefined));
  }
  return out;
}

/** YYYYMM for every month from `from` to today — the feed is served a month at a time. */
function monthsSince(from: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`);
  const now = new Date();
  while (d <= now) {
    out.push(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}

async function loadFed(from: string): Promise<RatesHistory> {
  const [policy, feeds] = await Promise.all([
    policyWithFallback("FED", from, async () => {
      type Effr = { refRates?: { effectiveDate?: string; targetRateTo?: number }[] };
      const raw = await fetchJson<Effr>(
        `https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=${from}&endDate=${new Date().toISOString().slice(0, 10)}`,
        { timeoutMs: 12000 },
      );
      return sortObs(
        (raw.refRates ?? []).flatMap((r) =>
          r.effectiveDate && typeof r.targetRateTo === "number"
            ? [{ date: r.effectiveDate, value: r.targetRateTo }]
            : [],
        ),
      );
    }),
    Promise.all(
      monthsSince(from).map((ym) =>
        fetchText(
          `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=${ym}`,
          { timeoutMs: 12000 },
        ).catch(() => ""),
      ),
    ),
  ]);
  const series = new Map<string, Obs[]>();
  for (const xml of feeds) {
    for (const [tag, obs] of parseTreasuryYieldXml(xml)) series.set(tag, [...(series.get(tag) ?? []), ...obs]);
  }
  return {
    policy,
    tenors: tenorsFrom(series, TREASURY_FIELDS.map((f) => ({ key: f.tag, tenor: f.tenor, label: f.label }))),
    curveSource: "US Treasury par curve",
  };
}

// ---------- ECB ----------

const EA_TENORS = [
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

const ECB_API = "https://data-api.ecb.europa.eu/service/data";

async function loadEcb(from: string): Promise<RatesHistory> {
  const keys = EA_TENORS.map((t) => t.key).join("+");
  const [policy, curveCsv] = await Promise.all([
    policyWithFallback("ECB", from, async () => {
      const csv = await fetchText(
        `${ECB_API}/FM/D.U2.EUR.4F.KR.DFR.LEV?startPeriod=${from}&format=csvdata&detail=dataonly`,
        { timeoutMs: 15000 },
      );
      return sortObs(parseSdmxCsv(csv, "DATA_TYPE_FM").get("LEV") ?? []);
    }),
    // One request for the whole curve: SDMX keys accept `+` alternatives.
    fetchText(
      `${ECB_API}/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.${keys}?startPeriod=${from}&format=csvdata&detail=dataonly`,
      { timeoutMs: 15000 },
    ),
  ]);
  return {
    policy,
    tenors: tenorsFrom(parseSdmxCsv(curveCsv, "DATA_TYPE_FM"), EA_TENORS),
    curveSource: "ECB AAA euro-area curve",
  };
}

// ---------- BOE ----------

/** BoE Interactive Database CSV: `DATE,CODE…` then `03 Aug 2026,3.75…`. */
export function parseBoeIadbCsv(csv: string): Map<string, Obs[]> {
  const lines = csv.trim().split(/\r?\n/);
  const header = lines[0]?.split(",").map((h) => h.trim()) ?? [];
  const out = new Map<string, Obs[]>();
  if (header[0] !== "DATE") return out;
  for (const line of lines.slice(1)) {
    const cols = line.split(",");
    const date = parseDayMonthYear(cols[0] ?? "");
    if (!date) continue;
    header.forEach((code, i) => {
      if (i > 0) push(out, code, date, num(cols[i]));
    });
  }
  return out;
}

function iadbDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  const mon = Object.keys(MONTHS).find((k) => MONTHS[k] === m) ?? "jan";
  return `${d}/${mon[0].toUpperCase()}${mon.slice(1)}/${y}`;
}

const BOE_OIS = [
  { sheet: "3. spot, short end", years: 1 / 12, label: "1M" },
  { sheet: "3. spot, short end", years: 0.25, label: "3M" },
  { sheet: "3. spot, short end", years: 0.5, label: "6M" },
  { sheet: "3. spot, short end", years: 1, label: "1Y" },
  { sheet: "3. spot, short end", years: 2, label: "2Y" },
  { sheet: "4. spot curve", years: 3, label: "3Y" },
  { sheet: "4. spot curve", years: 5, label: "5Y" },
  { sheet: "4. spot curve", years: 7, label: "7Y" },
  { sheet: "4. spot curve", years: 10, label: "10Y" },
  { sheet: "4. spot curve", years: 20, label: "20Y" },
  { sheet: "4. spot curve", years: 25, label: "25Y" },
];

/**
 * A BoE curve sheet: a `years:` row of maturities, then one row per day with
 * an Excel date in column A. Keyed by the label of each wanted maturity.
 */
export function parseBoeCurveSheet(
  rows: Cell[][],
  wanted: { years: number; label: string }[],
): Map<string, Obs[]> {
  const out = new Map<string, Obs[]>();
  const header = rows.find((r) => typeof r?.[0] === "string" && r[0].trim().toLowerCase().startsWith("years"));
  if (!header) return out;
  const cols = wanted.map((w) => ({
    label: w.label,
    // Maturities carry float noise (0.49999999999999994).
    index: header.findIndex((c, i) => i > 0 && typeof c === "number" && Math.abs(c - w.years) < 1e-3),
  }));
  for (const row of rows) {
    const serial = row?.[0];
    // Real dates only — the header block holds small numbers and #VALUE! cells.
    if (typeof serial !== "number" || serial < 30000) continue;
    const date = excelSerialToIso(serial);
    for (const c of cols) {
      const v = c.index > 0 ? row[c.index] : undefined;
      push(out, c.label, date, typeof v === "number" && Number.isFinite(v) ? v : null);
    }
  }
  return out;
}

/** The OIS workbook out of a BoE yield-curve zip, parsed into tenor series. */
export function parseBoeOisZip(zip: Buffer, fileMatch: RegExp): Map<string, Obs[]> {
  const entries = unzip(zip, (name) => fileMatch.test(name));
  const xlsx = [...entries.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).pop()?.[1];
  if (!xlsx) throw new Error("BoE: OIS workbook not found");
  const out = new Map<string, Obs[]>();
  for (const sheet of [...new Set(BOE_OIS.map((o) => o.sheet))]) {
    const parsed = parseBoeCurveSheet(
      readSheet(xlsx, sheet),
      BOE_OIS.filter((o) => o.sheet === sheet),
    );
    for (const [k, v] of parsed) out.set(k, v);
  }
  return out;
}

const BOE_CURVES = "https://www.bankofengland.co.uk/-/media/boe/files/statistics/yield-curves";

async function loadBoe(from: string): Promise<RatesHistory> {
  const [policy, latest] = await Promise.all([
    policyWithFallback("BOE", from, async () => {
      const csv = await fetchText(
        `https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=${iadbDate(from)}&Dateto=now&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`,
        { timeoutMs: 15000 },
      );
      return sortObs(parseBoeIadbCsv(csv).get("IUDBEDR") ?? []);
    }),
    fetchBuffer(`${BOE_CURVES}/latest-yield-curve-data.zip`, { timeoutMs: 20000 }).then((zip) =>
      parseBoeOisZip(zip, /^OIS daily data current month\.xlsx$/i),
    ),
  ]);

  // The latest file holds the current month only; earlier days come from the
  // archive, which changes once a month and is 12 MB, so it is cached apart.
  const earliest = [...latest.values()].flat().reduce((m, o) => (o.date < m ? o.date : m), "9999");
  let series = latest;
  if (earliest > from) {
    const archive = await cached("rates:boe-ois-archive", 12 * HOUR, async () => {
      const zip = await fetchBuffer(`${BOE_CURVES}/oisddata.zip`, { timeoutMs: 30000 });
      return recentOnly(parseBoeOisZip(zip, /to present\.xlsx$/i));
    }).catch(() => null);
    if (archive) {
      series = new Map(BOE_OIS.map((o) => [o.label, [...(archive.data[o.label] ?? []), ...(latest.get(o.label) ?? [])]]));
    }
  }

  return {
    policy,
    tenors: tenorsFrom(series, BOE_OIS.map((o) => ({ key: o.label, tenor: o.years, label: o.label }))),
    curveSource: "BoE SONIA OIS curve",
  };
}

// ---------- BOJ ----------

const JGB_TENORS = ["1Y", "2Y", "3Y", "5Y", "7Y", "10Y", "20Y", "30Y", "40Y"];

/** MOF JGB CSV: a title line, `Date,1Y,2Y…`, then `2026/9/1,1.527,…`. */
export function parseMofJgbCsv(csv: string): Map<string, Obs[]> {
  const lines = csv.split(/\r?\n/);
  const hi = lines.findIndex((l) => l.startsWith("Date,"));
  const out = new Map<string, Obs[]>();
  if (hi < 0) return out;
  const header = lines[hi].split(",").map((h) => h.trim());
  for (const line of lines.slice(hi + 1)) {
    const cols = line.split(",");
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(cols[0]?.trim() ?? "");
    if (!m) continue;
    const date = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    header.forEach((h, i) => {
      if (i > 0) push(out, h, date, num(cols[i]));
    });
  }
  return out;
}

const MOF_JGB = "https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate";

async function loadBoj(from: string): Promise<RatesHistory> {
  const [policy, current] = await Promise.all([
    fetchBisPolicy("BOJ", from).catch(() => [] as Obs[]),
    fetchText(`${MOF_JGB}/jgbcme.csv`, { timeoutMs: 15000 }).then(parseMofJgbCsv),
  ]);

  // The current file starts on the 1st; earlier days live in the full history
  // (1.2 MB since 1974), updated monthly, so it is cached apart.
  const earliest = [...current.values()].flat().reduce((m, o) => (o.date < m ? o.date : m), "9999");
  let series = current;
  if (earliest > from) {
    const history = await cached("rates:mof-jgb-all", 12 * HOUR, async () =>
      recentOnly(parseMofJgbCsv(await fetchText(`${MOF_JGB}/historical/jgbcme_all.csv`, { timeoutMs: 20000 }))),
    ).catch(() => null);
    if (history) {
      series = new Map(JGB_TENORS.map((t) => [t, [...(history.data[t] ?? []), ...(current.get(t) ?? [])]]));
    }
  }

  return {
    policy,
    tenors: tenorsFrom(series, JGB_TENORS.map((t) => ({ key: t, tenor: Number(t.slice(0, -1)), label: t }))),
    curveSource: "Japan MOF JGB curve",
  };
}

// ---------- RBA ----------

/**
 * RBA statistical table CSV: metadata rows, a `Series ID` row naming each
 * column, then `23-Sep-2026,4.35,…`.
 */
export function parseRbaCsv(csv: string, from: string): Map<string, Obs[]> {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
  const ids = lines.find((l) => l.startsWith("Series ID,"))?.split(",") ?? [];
  const out = new Map<string, Obs[]>();
  for (const line of lines) {
    const cols = line.split(",");
    const date = /^\d{2}-[A-Za-z]{3}-\d{4}$/.test(cols[0] ?? "") ? parseDayMonthYear(cols[0]) : null;
    if (!date || date < from) continue;
    ids.forEach((id, i) => {
      if (i > 0) push(out, id.trim(), date, num(cols[i]));
    });
  }
  return out;
}

const RBA_TENORS = [
  // Bank bills: the only daily sub-year rates the RBA still publishes (its
  // OIS columns stopped in 2022). They carry a small credit premium.
  { key: "FIRMMBAB30D", tenor: 1 / 12, label: "1M" },
  { key: "FIRMMBAB90D", tenor: 0.25, label: "3M" },
  { key: "FIRMMBAB180D", tenor: 0.5, label: "6M" },
  { key: "FCMYGBAG2D", tenor: 2, label: "2Y" },
  { key: "FCMYGBAG3D", tenor: 3, label: "3Y" },
  { key: "FCMYGBAG5D", tenor: 5, label: "5Y" },
  { key: "FCMYGBAG10D", tenor: 10, label: "10Y" },
];

async function loadRba(from: string): Promise<RatesHistory> {
  const table = (t: string) =>
    fetchText(`https://www.rba.gov.au/statistics/tables/csv/${t}-data.csv`, { timeoutMs: 20000 }).then((csv) =>
      parseRbaCsv(csv, from),
    );
  const [f1, f2] = await Promise.all([table("f1"), table("f2").catch(() => new Map<string, Obs[]>())]);

  const own = sortObs(f1.get("FIRMMCRTD") ?? []);
  const policy =
    own.length > 0
      ? own
      : await policyWithFallback("RBA", from, async () => {
          const asx = await fetchAsxRbaOdds();
          return asx ? [{ date: new Date().toISOString().slice(0, 10), value: asx.cashRate }] : [];
        });

  return {
    policy,
    tenors: tenorsFrom(new Map([...f1, ...f2]), RBA_TENORS),
    curveSource: "RBA bank bills + AGS",
  };
}

// ---------- BOC ----------

const BOC_TENORS = [
  { key: "V80691342", tenor: 1 / 12, label: "1M" },
  { key: "V80691344", tenor: 0.25, label: "3M" },
  { key: "V80691345", tenor: 0.5, label: "6M" },
  { key: "V80691346", tenor: 1, label: "1Y" },
  { key: "BD.CDN.2YR.DQ.YLD", tenor: 2, label: "2Y" },
  { key: "BD.CDN.3YR.DQ.YLD", tenor: 3, label: "3Y" },
  { key: "BD.CDN.5YR.DQ.YLD", tenor: 5, label: "5Y" },
  { key: "BD.CDN.7YR.DQ.YLD", tenor: 7, label: "7Y" },
  { key: "BD.CDN.10YR.DQ.YLD", tenor: 10, label: "10Y" },
  // The long benchmark is the 30-year bond.
  { key: "BD.CDN.LONG.DQ.YLD", tenor: 30, label: "30Y" },
];

type ValetObservations = { observations?: ({ d?: string } & Record<string, { v?: string } | string | undefined>)[] };

/** BoC Valet JSON: one row per day, one `{ v }` per series. */
export function parseValet(raw: ValetObservations): Map<string, Obs[]> {
  const out = new Map<string, Obs[]>();
  for (const row of raw.observations ?? []) {
    const date = row.d;
    if (typeof date !== "string") continue;
    for (const [key, cell] of Object.entries(row)) {
      if (key !== "d" && cell && typeof cell === "object") push(out, key, date, num(cell.v));
    }
  }
  return out;
}

async function loadBoc(from: string): Promise<RatesHistory> {
  const ids = ["V39079", ...BOC_TENORS.map((t) => t.key)].join(",");
  const raw = await fetchJson<ValetObservations>(
    `https://www.bankofcanada.ca/valet/observations/${ids}/json?start_date=${from}`,
    { timeoutMs: 15000 },
  );
  const series = parseValet(raw);
  const own = sortObs(series.get("V39079") ?? []);
  return {
    policy: own.length > 0 ? own : await fetchBisPolicy("BOC", from).catch(() => []),
    tenors: tenorsFrom(series, BOC_TENORS),
    curveSource: "BoC T-bills + benchmark bonds",
  };
}

// ---------- SNB ----------

/** SNB data portal CSV: `"2026-09-21";"J01M0";…;"0.171"` — id second, value last. */
export function parseSnbCsv(csv: string): Map<string, Obs[]> {
  const out = new Map<string, Obs[]>();
  for (const line of csv.split(/\r?\n/)) {
    const cols = line.split(";").map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cols.length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(cols[0])) continue;
    push(out, cols[1], cols[0], num(cols[cols.length - 1]));
  }
  return out;
}

const SNB_TENORS = [
  { key: "J01M0", tenor: 1, label: "1Y" },
  { key: "J02M0", tenor: 2, label: "2Y" },
  { key: "J03M0", tenor: 3, label: "3Y" },
  { key: "J05M0", tenor: 5, label: "5Y" },
  { key: "J07M0", tenor: 7, label: "7Y" },
  { key: "J10M0", tenor: 10, label: "10Y" },
  { key: "J20M0", tenor: 20, label: "20Y" },
  { key: "J30M0", tenor: 30, label: "30Y" },
];

async function loadSnb(from: string): Promise<RatesHistory> {
  const [policy, curveCsv] = await Promise.all([
    policyWithFallback("SNB", from, async () => {
      const csv = await fetchText(`https://data.snb.ch/api/cube/snbgwdzid/data/csv/en?fromDate=${from}`, {
        timeoutMs: 15000,
      });
      return sortObs(parseSnbCsv(csv).get("LZ") ?? []);
    }),
    // Daily 11:00 spot rates. The older `rendoblid` cube stopped in 2025.
    fetchText(
      `https://data.snb.ch/api/warehouse/cube/SNB1A.SNB.NSS.KZS.EID/data/csv/en?fromDate=${from}` +
        `&dimSel=LAUFZEIT(${SNB_TENORS.map((t) => t.key).join(",")}),ZEITPUNKT(A1100),frequency(P1D_L),AGGREGATIONSMETHODE(ZZ)`,
      { timeoutMs: 15000 },
    ),
  ]);
  return {
    policy,
    tenors: tenorsFrom(parseSnbCsv(curveCsv), SNB_TENORS),
    curveSource: "SNB Confederation spot curve",
  };
}

// ---------- RBNZ ----------

const NZ_TENORS = [
  { key: "TVC:NZ03MY", tenor: 0.25, label: "3M" },
  { key: "TVC:NZ06MY", tenor: 0.5, label: "6M" },
  { key: "TVC:NZ01Y", tenor: 1, label: "1Y" },
  { key: "TVC:NZ02Y", tenor: 2, label: "2Y" },
  { key: "TVC:NZ05Y", tenor: 5, label: "5Y" },
  { key: "TVC:NZ10Y", tenor: 10, label: "10Y" },
];

type ScannerRow = { s?: string; d?: (number | null)[] };

/**
 * TradingView scanner rows of [close, Perf.W, Perf.1M] → three dated points
 * per symbol. The performance columns are percentage changes of the yield
 * itself, which is enough to rebuild last week's and last month's level.
 */
export function parseScannerYields(rows: ScannerRow[], today: string): Map<string, Obs[]> {
  const day = (offset: number) => new Date(Date.parse(`${today}T12:00:00Z`) - offset * 86400_000).toISOString().slice(0, 10);
  const out = new Map<string, Obs[]>();
  for (const row of rows) {
    const [close, perfW, perfM] = row.d ?? [];
    if (!row.s || typeof close !== "number") continue;
    if (typeof perfM === "number" && perfM > -100) push(out, row.s, day(30), close / (1 + perfM / 100));
    if (typeof perfW === "number" && perfW > -100) push(out, row.s, day(7), close / (1 + perfW / 100));
    push(out, row.s, today, close);
  }
  return out;
}

async function loadRbnz(from: string): Promise<RatesHistory> {
  const [policy, scan] = await Promise.all([
    fetchBisPolicy("RBNZ", from).catch(() => [] as Obs[]),
    fetchJson<{ data?: ScannerRow[] }>("https://scanner.tradingview.com/global/scan", {
      method: "POST",
      timeoutMs: 15000,
      headers: {
        "Content-Type": "application/json",
        Origin: "https://www.tradingview.com",
        Referer: "https://www.tradingview.com/",
      },
      body: JSON.stringify({
        symbols: { tickers: NZ_TENORS.map((t) => t.key) },
        columns: ["close", "Perf.W", "Perf.1M"],
      }),
    }),
  ]);
  return {
    policy,
    tenors: tenorsFrom(parseScannerYields(scan.data ?? [], new Date().toISOString().slice(0, 10)), NZ_TENORS),
    curveSource: "NZ government yields (TradingView)",
  };
}

// ---------- entry point ----------

const LOADERS: Record<Bank, (from: string) => Promise<RatesHistory>> = {
  FED: loadFed,
  ECB: loadEcb,
  BOE: loadBoe,
  BOJ: loadBoj,
  RBA: loadRba,
  BOC: loadBoc,
  SNB: loadSnb,
  RBNZ: loadRbnz,
};

/** Policy rate and curve history for a bank, from `from` (ISO day) to today. */
export function loadRatesHistory(bank: Bank, from: string): Promise<RatesHistory> {
  return LOADERS[bank](from);
}
