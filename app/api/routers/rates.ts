/**
 * Interest Rates.
 *
 * FED: market-implied FOMC probabilities from Kalshi contract prices.
 * Other banks: probabilities derived from the yield curve, since no key-less
 * market-probability source exists for them. The `method` field tells the
 * client which one produced the numbers.
 *
 * Every bank's data comes from sources reachable from Vercel — see
 * `rateSources.ts`. One fetch covers six weeks, which rebuilds today's curve
 * and the week- and month-old policy paths without further requests.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { fetchFedOdds, type MeetingOdds } from "../lib/predictions";
import {
  BANKS,
  curveImpliedOdds,
  impliedForward,
  impliedPathOn,
  snapshotOn,
  upcomingMeetings,
  type Bank,
} from "../lib/curves";
import { loadRatesHistory } from "../lib/rateSources";

const MIN = 60_000;
const DAY = 86400_000;

const BankInput = z.object({
  bank: z.enum(["FED", "ECB", "BOE", "BOJ", "RBA", "BOC", "SNB", "RBNZ"]).default("FED"),
});

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

async function computeRates(bank: Bank) {
  const now = Date.now();
  const [history, fedOdds] = await Promise.all([
    loadRatesHistory(bank, isoDay(now - 45 * DAY)),
    bank === "FED" ? fetchFedOdds().catch(() => [] as MeetingOdds[]) : Promise.resolve(null),
  ]);
  const asOf = isoDay(now);
  const { policyRate: rate, curve, curveAsOf } = snapshotOn(history, asOf);
  if (rate == null) throw new Error(`${bank}: policy rate unavailable`);
  if (curve.length < 3) throw new Error(`${bank}: curve unavailable`);
  const meetings = upcomingMeetings(bank);

  let odds: MeetingOdds[];
  let method: "market" | "curve";

  /**
   * Kalshi tickers encode only the meeting month (…-27DEC-H0), so match on
   * month and carry the real FOMC date from the schedule — otherwise every
   * row renders as the 1st.
   */
  const byMonth = new Map((fedOdds ?? []).map((o) => [o.date.slice(0, 7), o]));
  const matched = meetings.flatMap((date) => {
    const match = byMonth.get(date.slice(0, 7));
    return match ? [{ ...match, date }] : [];
  });
  if (matched.length > 0) {
    odds = matched;
    method = "market";
  } else {
    odds = curveImpliedOdds(curve, rate, meetings);
    method = "curve";
  }

  const forward = impliedForward(rate, odds);

  return {
    bank,
    label: BANKS.find((b) => b.value === bank)?.label ?? bank,
    policyRate: rate,
    curve,
    curveAsOf,
    curveSource: history.curveSource,
    meetings: odds,
    forward,
    pathToday: [{ date: asOf, rate }, ...forward],
    pathWeek: impliedPathOn(history, bank, isoDay(now - 7 * DAY)),
    pathMonth: impliedPathOn(history, bank, isoDay(now - 30 * DAY)),
    method,
  };
}

export const ratesRouter = createRouter({
  outlook: publicQuery.input(BankInput).query(async ({ input }) => {
    const r = await cached(cacheKey("rates:outlook:v5", input), 10 * MIN, () =>
      computeRates(input.bank as Bank),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  banks: publicQuery.query(() => ({ banks: BANKS.map((b) => ({ value: b.value, label: b.label })) })),
});
