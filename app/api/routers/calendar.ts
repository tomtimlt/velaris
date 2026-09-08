/**
 * Economic Calendar. Source: ForexFactory weekly JSON.
 * Cached for an hour — the endpoint 429s on burst and only changes on release.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey, withRetry } from "../lib/http";
import { fetchCalendar, CALENDAR_CURRENCIES, type CalendarWeek } from "../lib/calendar";

const MIN = 60_000;

const WeekInput = z.object({
  week: z.enum(["lastweek", "thisweek", "nextweek"]).default("thisweek"),
});

export const calendarRouter = createRouter({
  events: publicQuery.input(WeekInput).query(async ({ input }) => {
    // 15 min: actuals land as releases print, but both upstreams rate-limit.
    // Key is versioned: bump it whenever the cached payload shape changes,
    // otherwise a running process keeps serving the old structure.
    const r = await cached(cacheKey("calendar:v2", { week: input.week }), 15 * MIN, () =>
      withRetry(() => fetchCalendar(input.week as CalendarWeek), { attempts: 3, baseMs: 800 }),
    );


    return {
      events: r.data.events,
      source: r.data.source,
      currencies: CALENDAR_CURRENCIES,
      stale: r.stale,
      updatedAt: r.updatedAt,
    };
  }),
});
