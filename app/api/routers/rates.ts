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
  upcomingMeetings,
  type Bank,
} from "../lib/curves";

const MIN = 60_000;

const BankInput = z.object({
  bank: z.enum(["FED", "ECB", "BOE", "BOJ", "RBA", "BOC", "SNB", "RBNZ"]).default("FED"),
});

async function computeRates(bank: Bank) {
  const [curve, policyRate] = await Promise.all([fetchCurve(bank), fetchPolicyRate(bank)]);
  const rate = policyRate ?? curve[0].yield;
  const meetings = upcomingMeetings(bank);

  let odds: MeetingOdds[];
  let method: "market" | "curve";

  if (bank === "FED") {
    try {
      const fed = await fetchFedOdds();
      /**
       * Kalshi tickers encode only the meeting month (…-27DEC-H0), so match on
       * month and carry the real FOMC date from the schedule — otherwise every
       * row renders as the 1st.
       */
      odds = meetings
        .map((date) => {
          const match = fed.find((o) => o.date.slice(0, 7) === date.slice(0, 7));
          return match ? { ...match, date } : undefined;
        })
        .filter((o): o is MeetingOdds => o != null);
      method = "market";
      if (odds.length === 0) throw new Error("No overlapping FOMC markets");
    } catch {
      odds = curveImpliedOdds(curve, rate, meetings);
      method = "curve";
    }
  } else {
    odds = curveImpliedOdds(curve, rate, meetings);
    method = "curve";
  }

  /**
   * Forward path: the policy rate compounded by each meeting's expected move,
   * which is what the forward-rate bars show.
   */
  let running = rate;
  const forward = odds.map((o) => {
    running += o.expectedBps / 100;
    return { date: o.date, rate: running };
  });

  return {
    bank,
    label: BANKS.find((b) => b.value === bank)?.label ?? bank,
    policyRate: rate,
    curve,
    meetings: odds,
    forward,
    method,
  };
}

export const ratesRouter = createRouter({
  outlook: publicQuery.input(BankInput).query(async ({ input }) => {
    const r = await cached(cacheKey("rates:outlook:v2", input), 10 * MIN, () =>
      computeRates(input.bank as Bank),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),

  banks: publicQuery.query(() => ({ banks: BANKS.map((b) => ({ value: b.value, label: b.label })) })),
});
