/**
 * Historical stress windows replayed on real returns. Assets that do not
 * cover a window are listed in `uncovered` — never zero-filled.
 */

export type StressId = "gfc" | "covid" | "taper" | "cny" | "brexit" | "rate2022";

export type StressScenario = {
  id: StressId;
  label: string;
  start: string;
  end: string;
};

export const STRESS_SCENARIOS: StressScenario[] = [
  { id: "gfc", label: "GFC 2008", start: "2008-09-01", end: "2009-03-09" },
  { id: "covid", label: "COVID 2020", start: "2020-02-19", end: "2020-03-23" },
  { id: "taper", label: "Taper 2013", start: "2013-05-21", end: "2013-06-24" },
  { id: "cny", label: "CNY 2015", start: "2015-08-10", end: "2015-08-26" },
  { id: "brexit", label: "Brexit 2016", start: "2016-06-20", end: "2016-06-27" },
  { id: "rate2022", label: "Rate 2022", start: "2022-01-03", end: "2022-10-14" },
];

export type Dated = { dates: string[]; closes: number[] };

export type StressRow = {
  id: StressId;
  label: string;
  start: string;
  end: string;
  covered: boolean;
  uncovered: string[];
  assetReturns: { key: string; ret: number }[];
  portfolio: number | null;
};

function windowReturn(h: Dated, start: string, end: string): number | null {
  let first: number | null = null;
  let last: number | null = null;
  for (let i = 0; i < h.dates.length; i++) {
    const d = h.dates[i];
    if (d >= start && d <= end) {
      if (first == null) first = h.closes[i];
      last = h.closes[i];
    }
  }
  if (first == null || last == null || first === 0) return null;
  return last / first - 1;
}

function covers(h: Dated, start: string, end: string): boolean {
  if (h.dates.length === 0) return false;
  return h.dates[0] <= start && h.dates[h.dates.length - 1] >= end;
}

export function replayStress(
  histories: Record<string, Dated | null>,
  weights: Record<string, number>,
): StressRow[] {
  return STRESS_SCENARIOS.map((s) => {
    const uncovered: string[] = [];
    const assetReturns: { key: string; ret: number }[] = [];
    let port = 0;
    let wSum = 0;
    for (const [key, w] of Object.entries(weights)) {
      if (w === 0) continue;
      const h = histories[key];
      if (!h || !covers(h, s.start, s.end)) {
        uncovered.push(key);
        continue;
      }
      const r = windowReturn(h, s.start, s.end);
      if (r == null) {
        uncovered.push(key);
        continue;
      }
      assetReturns.push({ key, ret: r });
      port += w * r;
      wSum += w;
    }
    const covered = uncovered.length === 0 && assetReturns.length > 0;
    return {
      ...s,
      covered,
      uncovered,
      assetReturns,
      portfolio: wSum > 0 ? port / wSum : null,
    };
  });
}
