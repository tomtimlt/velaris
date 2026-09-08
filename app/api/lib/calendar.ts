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
  /** Publishing agency, and its page. */
  source: string | null;
  sourceUrl: string | null;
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
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchCalendar(
  week: CalendarWeek,
): Promise<{ events: CalendarEvent[]; source: CalendarSource }> {
  try {
    return { events: await fetchTradingView(week), source: "tradingview" };
  } catch {
    return { events: await fetchForexFactory(week), source: "forexfactory" };
  }
}
