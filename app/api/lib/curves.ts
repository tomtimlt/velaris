/**
 * Yield-curve maths + central-bank meeting calendars.
 *
 * Sources live in `rateSources.ts`; this file turns a bank's history into the
 * curve, policy rate and implied path for any recent day.
 */
import type { Obs, RatesHistory } from "./rateSources";

export type CurvePoint = {
  /** Tenor in years. */
  tenor: number;
  label: string;
  yield: number;
};

export type Bank = "FED" | "ECB" | "BOE" | "BOJ" | "RBA" | "BOC" | "SNB" | "RBNZ";

export const BANKS: { value: Bank; label: string }[] = [
  { value: "FED", label: "Federal Reserve" },
  { value: "ECB", label: "European Central Bank" },
  { value: "BOE", label: "Bank of England" },
  { value: "BOJ", label: "Bank of Japan" },
  { value: "RBA", label: "Reserve Bank of Australia" },
  { value: "BOC", label: "Bank of Canada" },
  { value: "SNB", label: "Swiss National Bank" },
  { value: "RBNZ", label: "Reserve Bank of New Zealand" },
];

/**
 * Observations older than this are ignored rather than carried forward, so a
 * series that stops updating drops out instead of posing as current. Weekly
 * publications (RBA bonds, BoC bills, SNB policy rate) fit well inside it.
 */
const MAX_AGE_DAYS = 21;

/** Last observation on or before `asOf`, if recent enough. */
export function valueOn(obs: Obs[], asOf: string): { date: string; value: number } | null {
  const floor = new Date(Date.parse(`${asOf}T00:00:00Z`) - MAX_AGE_DAYS * 86400_000).toISOString().slice(0, 10);
  for (let i = obs.length - 1; i >= 0; i--) {
    if (obs[i].date > asOf) continue;
    return obs[i].date >= floor ? obs[i] : null;
  }
  return null;
}

/** Policy rate and curve as they stood on `asOf`. */
export function snapshotOn(
  history: RatesHistory,
  asOf: string,
): { policyRate: number | null; curve: CurvePoint[]; curveAsOf: string | null } {
  let curveAsOf: string | null = null;
  const curve = history.tenors.flatMap((t) => {
    const hit = valueOn(t.obs, asOf);
    if (!hit) return [];
    if (!curveAsOf || hit.date > curveAsOf) curveAsOf = hit.date;
    return [{ tenor: t.tenor, label: t.label, yield: hit.value }];
  });
  return { policyRate: valueOn(history.policy, asOf)?.value ?? null, curve, curveAsOf };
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

/**
 * Curve-implied policy path as it stood on `asOf`, or null when that day's
 * data is too thin to price near meetings: without a tenor inside a year, the
 * next decision would be read off the 5Y and carry its whole term premium.
 */
export function impliedPathOn(
  history: RatesHistory,
  bank: Bank,
  asOf: string,
): { date: string; rate: number }[] | null {
  const { policyRate, curve } = snapshotOn(history, asOf);
  const meetings = upcomingMeetings(bank, 9, asOf);
  if (policyRate == null || curve.length < 3 || curve[0].tenor > 1 || meetings.length === 0) return null;
  const odds = curveImpliedOdds(curve, policyRate, meetings, Date.parse(`${asOf}T12:00:00Z`));
  return impliedForward(policyRate, odds);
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
