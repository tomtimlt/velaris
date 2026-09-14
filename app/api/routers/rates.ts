/**
 * Interest Rates.
 *
 * FED: market-implied FOMC probabilities from Kalshi contract prices.
 * Other banks: probabilities derived from the sovereign curve, since no
 * key-less market-probability source exists for them. The `method` field tells
 * the client which one produced the numbers.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { fetchFedOdds, type MeetingOdds } from "../lib/predictions";
import {
  BANKS,
  curveImpliedOdds,
  fetchCurve,
  fetchPolicyRate,
  historicalImpliedPath,
  impliedForward,
  upcomingMeetings,
  type Bank,
} from "../lib/curves";

const MIN = 60_000;

const BankInput = z.object({
  bank: z.enum(["FED", "ECB", "BOE", "BOJ", "RBA", "BOC", "SNB", "RBNZ"]).default("FED"),
});

async function computeRates(bank: Bank) {
  const [curve, policyRate, fedOdds] = await Promise.all([
    fetchCurve(bank),
    fetchPolicyRate(bank),
    bank === "FED" ? fetchFedOdds().catch(() => [] as MeetingOdds[]) : Promise.resolve(null),
  ]);
  const rate = policyRate ?? curve[0]?.yield;
  if (rate == null) throw new Error(`${bank}: rates unavailable`);
  const meetings = upcomingMeetings(bank);

  let odds: MeetingOdds[];
  let method: "market" | "curve";

  if (bank === "FED") {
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
    } else if (curve.length > 0) {
      odds = curveImpliedOdds(curve, rate, meetings);
      method = "curve";
    } else {
      throw new Error("FED: rates unavailable");
    }
  } else {
    odds = curveImpliedOdds(curve, rate, meetings);
    method = "curve";
  }

  const forward = impliedForward(rate, odds);

  const asOf = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const [pathWeek, pathMonth] = await Promise.all([
    historicalImpliedPath(bank, weekAgo),
    historicalImpliedPath(bank, monthAgo),
  ]);

  return {
    bank,
    label: BANKS.find((b) => b.value === bank)?.label ?? bank,
    policyRate: rate,
    curve,
    meetings: odds,
    forward,
    pathToday: [{ date: asOf, rate }, ...forward],
    pathWeek: pathWeek,
    pathMonth: pathMonth,
    method,
  };
}

export const ratesRouter = createRouter({
  outlook: publicQuery.input(BankInput).query(async ({ input }) => {
    const r = await cached(cacheKey("rates:outlook:v4", input), 10 * MIN, () =>
      computeRates(input.bank as Bank),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  banks: publicQuery.query(() => ({ banks: BANKS.map((b) => ({ value: b.value, label: b.label })) })),
});
