/**
 * Economic calendar.
 *
 * Primary: TradingView's public calendar endpoint — the only key-less source
 * found that publishes *actual* released values alongside forecast and
 * previous, plus units and the reference period.
 *
 * Fallback: ForexFactory's weekly JSON. It is forecast-only (the feed carries
 * no `actual` field at all), so the Actual column is empty when it is in use.
 * That endpoint also rate-limits hard, hence the long cache TTL on both.
 */
import { fetchJson } from "./http";

export type Impact = "High" | "Medium" | "Low" | "Holiday";

export type CalendarEvent = {
  id: string;
  title: string;
  /** Currency code the event belongs to. */
  country: string;
  /** ISO timestamp. */
  date: string;
  impact: Impact;
  actual: string | null;
  forecast: string | null;
  previous: string | null;
  /** Reference period, e.g. "Jul" or "Q2". */
  period: string | null;
  /** actual vs forecast: 1 beat, -1 miss, 0 in line, null when not comparable. */
  surprise: number | null;
  /** What the indicator measures — shown when a row is expanded. */
  comment: string | null;
  source: string | null;
  sourceUrl: string | null;
  /** Analyst survey range around the consensus, when we can estimate it. */
  forecastLow: string | null;
  forecastHigh: string | null;
  /**
   * actual vs survey range: 1 above the high, -1 below the low, 0 inside
   * (including a print that missed the point forecast but stayed in range).
   * Falls back to the point-forecast surprise when no range is known.
   */
  shock: number | null;
};

export type CalendarWeek = "lastweek" | "thisweek" | "nextweek";
export type CalendarSource = "tradingview" | "forexfactory";

export const CALENDAR_CURRENCIES = [
  "USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "NZD", "CNY",
];

/** Sunday-to-Saturday bounds for the requested week. */
function weekBounds(week: CalendarWeek): { from: Date; to: Date } {
  const now = new Date();
  const sunday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - now.getUTCDay()),
  );
  const offset = week === "lastweek" ? -7 : week === "nextweek" ? 7 : 0;
  const from = new Date(sunday.getTime() + offset * 86400_000);
  return { from, to: new Date(from.getTime() + 7 * 86400_000 - 1000) };
}

// ---------- TradingView ----------

type TvEvent = {
  id?: string;
  title?: string;
  currency?: string;
  date?: string;
  importance?: number;
  actual?: number | null;
  forecast?: number | null;
  previous?: number | null;
  unit?: string;
  period?: string;
  comment?: string;
  source?: string;
  source_url?: string;
};

/** TradingView grades importance as -1 low / 0 medium / 1 high. */
function tvImpact(importance: number | undefined): Impact {
  if (importance === 1) return "High";
  if (importance === 0) return "Medium";
  return "Low";
}

/** Renders a numeric value with its unit, matching how the source displays it. */
function withUnit(value: number | null | undefined, unit: string | undefined): string | null {
  if (value == null) return null;
  const abs = Math.abs(value);
  const digits = abs >= 1000 ? 0 : abs >= 100 ? 1 : 2;
  const num = Number.isInteger(value) ? String(value) : value.toFixed(digits);
  if (!unit) return num;
  // Currency symbols lead, everything else trails.
  return /^[%a-z]/i.test(unit) ? `${num}${unit === "%" ? "" : " "}${unit}` : `${unit}${num}`;
}

async function fetchTradingView(week: CalendarWeek): Promise<CalendarEvent[]> {
  const { from, to } = weekBounds(week);
  const url =
    `https://economic-calendar.tradingview.com/events` +
    `?from=${encodeURIComponent(from.toISOString())}` +
    `&to=${encodeURIComponent(to.toISOString())}` +
    `&countries=${["US", "EU", "GB", "JP", "AU", "CA", "CH", "NZ", "CN"].join(",")}`;

  const raw = await fetchJson<{ result?: TvEvent[] }>(url, {
    timeoutMs: 20000,
    headers: {
      Origin: "https://www.tradingview.com",
      Referer: "https://www.tradingview.com/",
    },
  });

  const items = raw.result ?? [];
  if (items.length === 0) throw new Error(`Calendar: empty TradingView ${week}`);

  return items
    .filter((e) => e.title && e.date && e.currency)
    .map((e, i) => {
      const actual = withUnit(e.actual, e.unit);
      const forecast = withUnit(e.forecast, e.unit);
      const surprise =
        e.actual != null && e.forecast != null
          ? e.actual === e.forecast
            ? 0
            : e.actual > e.forecast
              ? 1
              : -1
          : null;
      return {
        id: e.id ?? `${week}-${i}`,
        title: e.title as string,
        country: e.currency as string,
        date: new Date(e.date as string).toISOString(),
        impact: tvImpact(e.importance),
        actual,
        forecast,
        previous: withUnit(e.previous, e.unit),
        period: e.period ?? null,
        surprise,
        comment: e.comment ?? null,
        source: e.source ?? null,
        sourceUrl: e.source_url ?? null,
        forecastLow: null,
        forecastHigh: null,
        shock: surprise,
      } satisfies CalendarEvent;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- ForexFactory fallback ----------

type FfEvent = {
  title?: string;
  country?: string;
  date?: string;
  impact?: string;
  forecast?: string;
  previous?: string;
};

function ffImpact(raw: string | undefined): Impact {
  switch ((raw ?? "").toLowerCase()) {
    case "high":
      return "High";
    case "medium":
      return "Medium";
    case "holiday":
      return "Holiday";
    default:
      return "Low";
  }
}

async function fetchForexFactory(week: CalendarWeek): Promise<CalendarEvent[]> {
  const raw = await fetchJson<FfEvent[]>(
    `https://nfs.faireconomy.media/ff_calendar_${week}.json`,
    { timeoutMs: 15000 },
  );
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error(`Calendar: empty ForexFactory ${week}`);
  }

  return raw
    .filter((e) => e.title && e.date)
    .map((e, i) => ({
      id: `${week}-ff-${i}`,
      title: e.title as string,
      country: e.country ?? "",
      date: new Date(e.date as string).toISOString(),
      impact: ffImpact(e.impact),
      actual: null,
      forecast: e.forecast?.trim() || null,
      previous: e.previous?.trim() || null,
      period: null,
      surprise: null,
      // The fallback feed carries titles only, no descriptive metadata.
      comment: null,
      source: null,
      sourceUrl: null,
      forecastLow: null,
      forecastHigh: null,
      shock: null,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchCalendar(
  week: CalendarWeek,
): Promise<{ events: CalendarEvent[]; source: CalendarSource }> {
  let packed: { events: CalendarEvent[]; source: CalendarSource };
  try {
    packed = { events: await fetchTradingView(week), source: "tradingview" };
  } catch {
    packed = { events: await fetchForexFactory(week), source: "forexfactory" };
  }
  try {
    packed.events = await attachSurveyRanges(packed.events, week);
  } catch {
    /* Range is additive — a missed FXStreet pull must not blank the calendar. */
  }
  return packed;
}

// ---------- Survey range (FXStreet history → typical surprise band) ----------

type FsPrint = {
  eventId: string;
  name: string;
  currency: string;
  date: string;
  actual: number | null;
  consensus: number | null;
  unit: string | null;
};

const FS_HEADERS = {
  Origin: "https://www.fxstreet.com",
  Referer: "https://www.fxstreet.com/economic-calendar",
  Accept: "application/json",
};

function tokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w.length > 2),
  );
}

function titleOverlap(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (A.size === 0 || B.size === 0) return 0;
  let n = 0;
  for (const t of A) if (B.has(t)) n += 1;
  return n / Math.min(A.size, B.size);
}

/** 1σ band around the consensus from historical (actual − forecast) surprises. */
export function surpriseBand(
  samples: { actual: number; consensus: number }[],
  consensus: number,
): { low: number; high: number; sigma: number } | null {
  if (!Number.isFinite(consensus) || samples.length < 4) return null;
  const deltas = samples.map((s) => s.actual - s.consensus);
  const mean = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  const variance = deltas.reduce((a, d) => a + (d - mean) ** 2, 0) / deltas.length;
  const sigma = Math.sqrt(variance);
  if (!Number.isFinite(sigma)) return null;
  // A zero-history-vol print still needs a visible band; 0.1 is one typical CPI tick.
  const width = Math.max(sigma, 0.1);
  return { low: consensus - width, high: consensus + width, sigma };
}

export function shockOf(
  actual: number | null,
  forecast: number | null,
  low: number | null,
  high: number | null,
): number | null {
  if (actual == null) return null;
  if (low != null && high != null) {
    if (actual < low) return -1;
    if (actual > high) return 1;
    return 0;
  }
  if (forecast == null) return null;
  if (actual === forecast) return 0;
  return actual > forecast ? 1 : -1;
}

function fmtBand(value: number, unit: string | null): string {
  const abs = Math.abs(value);
  const digits = abs >= 1000 ? 0 : abs >= 100 ? 1 : 2;
  const num = value.toFixed(digits);
  if (!unit) return num;
  return /^[%a-z]/i.test(unit) ? `${num}${unit === "%" ? "" : " "}${unit}` : `${unit}${num}`;
}

async function fetchFxStreetWindow(
  from: Date,
  to: Date,
  vols: Array<"HIGH" | "MEDIUM"> = ["MEDIUM", "HIGH"],
): Promise<FsPrint[]> {
  const q = vols.map((v) => `volatilities=${v}`).join("&");
  const url =
    `https://calendar-api.fxstreet.com/en/api/v1/eventDates/` +
    `${from.toISOString()}/${to.toISOString()}?${q}`;
  const raw = await fetchJson<
    {
      eventId?: string;
      name?: string;
      currencyCode?: string;
      dateUtc?: string;
      actual?: number | null;
      consensus?: number | null;
      unit?: string | null;
    }[]
  >(url, { timeoutMs: 20000, headers: FS_HEADERS });
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e) => e.eventId && e.name && e.currencyCode && e.dateUtc)
    .map((e) => ({
      eventId: e.eventId as string,
      name: e.name as string,
      currency: e.currencyCode as string,
      date: new Date(e.dateUtc as string).toISOString(),
      actual: typeof e.actual === "number" ? e.actual : null,
      consensus: typeof e.consensus === "number" ? e.consensus : null,
      unit: e.unit ?? null,
    }));
}

function historyByEvent(prints: FsPrint[]): Map<string, { actual: number; consensus: number }[]> {
  const map = new Map<string, { actual: number; consensus: number }[]>();
  for (const p of prints) {
    if (p.actual == null || p.consensus == null) continue;
    const list = map.get(p.eventId) ?? [];
    list.push({ actual: p.actual, consensus: p.consensus });
    map.set(p.eventId, list);
  }
  return map;
}

async function attachSurveyRanges(events: CalendarEvent[], week: CalendarWeek): Promise<CalendarEvent[]> {
  const { from, to } = weekBounds(week);
  const historyFrom = new Date(from.getTime() - 180 * 86400_000);
  const [weekPrints, historyPrints] = await Promise.all([
    fetchFxStreetWindow(from, to),
    fetchFxStreetWindow(historyFrom, to, ["HIGH"]),
  ]);
  if (weekPrints.length === 0) return events;

  const hist = historyByEvent(historyPrints);
  const used = new Set<number>();

  return events.map((ev) => {
    const ts = Date.parse(ev.date);
    let best: FsPrint | null = null;
    let bestScore = 0;
    for (let i = 0; i < weekPrints.length; i++) {
      if (used.has(i)) continue;
      const p = weekPrints[i];
      if (p.currency !== ev.country) continue;
      const dt = Math.abs(Date.parse(p.date) - ts);
      if (dt > 50 * 60_000) continue;
      const overlap = titleOverlap(ev.title, p.name);
      if (overlap < 0.4) continue;
      const score = overlap - dt / (50 * 60_000) * 0.2;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (!best || best.consensus == null) return ev;
    const idx = weekPrints.indexOf(best);
    if (idx >= 0) used.add(idx);

    const samples = (hist.get(best.eventId) ?? []).filter((s) => Number.isFinite(s.actual));
    const band = surpriseBand(samples, best.consensus);
    if (!band) return ev;

    const low = fmtBand(band.low, best.unit);
    const high = fmtBand(band.high, best.unit);
    const actualNum =
      best.actual ??
      (ev.actual ? Number(String(ev.actual).replace(/[^0-9.\-]+/g, "")) : null);
    const actual = actualNum != null && Number.isFinite(actualNum) ? actualNum : null;
    return {
      ...ev,
      forecastLow: low,
      forecastHigh: high,
      shock: shockOf(actual, best.consensus, band.low, band.high),
    };
  });
}
