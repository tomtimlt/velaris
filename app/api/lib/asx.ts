/**
 * ASX RBA Rate Tracker — market-implied odds for the next RBA decision.
 *
 * Derived from the 30-day interbank cash rate futures, which are an actual
 * traded instrument on the cash rate, so this is a real market price rather
 * than a spread read off a yield curve. It is the only key-less
 * market-probability source found for a bank other than the Fed.
 *
 * The two files are published with a .csv extension but contain JSON; the
 * page at /futures-market/rba-rate-tracker fetches them directly.
 */
import { fetchJson } from "./http";

const BASE = "https://www.asx.com.au/content/dam/asx/data";

type DynamicText = {
  /** The RBA's own target cash rate, as a percentage. */
  RBA_Trgt_Cash_Rate?: number;
  /** Next scheduled decision, ISO date. */
  Nxt_RBA_Mtng_Dt?: string;
  /** Cash rate the futures strip settles to, and its distance from target. */
  Ftre_Cash_Rate?: number;
  Ftre_Cash_Rate_Change?: number;
};

type MarketExp = {
  Ftre_Cash_Rate_Change?: number;
  days?: { Stlmnt_Dt?: string; Prob_No_Change?: number; Prob_Change?: number }[];
};

export type AsxRbaOdds = {
  /** Official target cash rate — not the OECD proxy FRED publishes. */
  cashRate: number;
  /** Official next meeting date, ISO. */
  nextMeeting: string;
  cut: number;
  hold: number;
  hike: number;
  expectedBps: number;
  /** Rate the futures strip settles to, further out than the next meeting. */
  futureRate: number | null;
  /** Settlement date the probabilities were priced on. */
  asOf: string | null;
};

/** One RBA step. The bank has not moved by anything else in decades. */
const STEP_BPS = 25;

/**
 * Splits a single "probability of a change" into a direction.
 *
 * The tracker publishes how likely a move is, not which way; the futures
 * strip supplies the sign. A strip below the target prices easing, so the
 * probability belongs in the cut column.
 */
export function splitOdds(
  probChange: number,
  futureChange: number,
): { cut: number; hold: number; hike: number; expectedBps: number } {
  const change = Math.min(100, Math.max(0, probChange));
  const hold = 100 - change;
  const easing = futureChange < 0;
  const bps = (change / 100) * STEP_BPS * (easing ? -1 : 1);
  return {
    cut: easing ? change : 0,
    hold,
    hike: easing ? 0 : change,
    // A fully priced hold times -1 yields negative zero, which superjson
    // transports as a special value rather than a number — the client then
    // gets something its formatters cannot call toFixed on.
    expectedBps: bps === 0 ? 0 : bps,
  };
}

export async function fetchAsxRbaOdds(): Promise<AsxRbaOdds | null> {
  try {
    const [meta, exp] = await Promise.all([
      fetchJson<DynamicText>(`${BASE}/dynamic_text.csv`, { timeoutMs: 20000 }),
      fetchJson<MarketExp>(`${BASE}/market_exp.csv`, { timeoutMs: 20000 }),
    ]);

    const cashRate = meta.RBA_Trgt_Cash_Rate;
    const nextMeeting = meta.Nxt_RBA_Mtng_Dt;
    if (typeof cashRate !== "number" || !nextMeeting) return null;

    // `days` runs newest-first, so the head is the latest settlement.
    const latest = (exp.days ?? []).find((d) => typeof d.Prob_Change === "number");
    if (!latest) return null;

    const futureChange = exp.Ftre_Cash_Rate_Change ?? meta.Ftre_Cash_Rate_Change ?? 0;

    return {
      cashRate,
      nextMeeting,
      ...splitOdds(latest.Prob_Change ?? 0, futureChange),
      futureRate: meta.Ftre_Cash_Rate ?? null,
      asOf: latest.Stlmnt_Dt ?? null,
    };
  } catch {
    return null;
  }
}
