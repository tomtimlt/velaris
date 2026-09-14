/**
 * Prediction markets.
 *
 * Primary: Polymarket (Gamma for markets, CLOB for price history).
 * Fallback: Kalshi, which is reachable from networks where Polymarket is
 * DNS-blocked (France redirects it to the regulator's notice page). Both are
 * key-less. The active source is reported to the client so the panel can
 * label it.
 */
import { fetchJson } from "./http";

export type PredictionMarket = {
  id: string;
  question: string;
  /** Probability of the primary outcome, 0-100. */
  probability: number;
  url: string;
  volume24h: number;
  /** 30-day probability history, oldest → newest. */
  history: { date: string; value: number }[];
  /** Percentage change of the probability over the window. */
  changePct: number;
};

export type PredictionSource = "polymarket" | "kalshi";

// ---------- Polymarket ----------

const GAMMA = "https://gamma-api.polymarket.com";
const CLOB = "https://clob.polymarket.com";

/** Tags whose markets are macro-relevant. */
const POLY_TAGS = ["economy", "geopolitics", "politics"];

/**
 * Keep G10 policy, G7 inflation, recession and real geopolitics. Drop trivia
 * (South African CPI, company-of-the-month) and cap how many Fed legs we keep
 * so the board is not a FOMC wall.
 */
const MACRO_RE =
  /\b(fed|fomc|ecb|boe|boj|rba|boc|snb|rbnz|norges|riksbank|pboc|powell|lagarde|bailey|ueda|rate|rates|inflation|cpi|pce|recession|gdp|unemploy|jobs|payroll|treasury|yield|dollar|tariff|opec|oil|crude|debt|default|shutdown|sanction|ceasefire|strike|war|invade|blockade|nuclear|election|hormuz|taiwan|ukraine|iran|israel|gaza|china|russia)\b/i;

const SKIP_RE =
  /\b(south africa|south african|rand\b|nigeria|kenya|zambia|ghana|egypt|morocco|argentina|chile|colombia|peru|vietnam|thailand|philippines|largest company|will .* be the largest|oscar|super bowl|nfl|nba|uefa|premier league)\b/i;

const FED_RE = /\b(fed|fomc|powell|federal reserve)\b/i;
const BANK_RE = /\b(ecb|boe|boj|rba|boc|snb|rbnz|norges|riksbank|pboc|lagarde|bailey|ueda)\b/i;

type GammaMarket = {
  id: string;
  question?: string;
  groupItemTitle?: string;
  slug?: string;
  outcomePrices?: string;
  clobTokenIds?: string;
  volume24hr?: number;
  closed?: boolean;
};

type GammaEvent = {
  title?: string;
  slug?: string;
  markets?: GammaMarket[];
};

export function isMacroQuestion(title: string): boolean {
  if (SKIP_RE.test(title)) return false;
  return MACRO_RE.test(title);
}

export function rankMacroQuestion(title: string): number {
  let score = 1;
  if (BANK_RE.test(title)) score += 3;
  if (/\b(cpi|inflation|pce|recession|tariff|opec|oil|ceasefire|war|election)\b/i.test(title)) {
    score += 2;
  }
  if (FED_RE.test(title)) score -= 1;
  return score;
}

function parseJsonArray(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

async function polyHistory(tokenId: string): Promise<{ date: string; value: number }[]> {
  type Hist = { history?: { t: number; p: number }[] };
  const raw = await fetchJson<Hist>(
    `${CLOB}/prices-history?market=${tokenId}&interval=1m&fidelity=60`,
    { timeoutMs: 12000 },
  );
  return (raw.history ?? []).map((h) => ({
    date: new Date(h.t * 1000).toISOString().slice(0, 10),
    value: h.p * 100,
  }));
}

export async function fetchPolymarket(limit = 12): Promise<PredictionMarket[]> {
  const events: GammaEvent[] = [];
  for (const tag of POLY_TAGS) {
    const batch = await fetchJson<GammaEvent[]>(
      `${GAMMA}/events?limit=25&closed=false&order=volume24hr&ascending=false&tag_slug=${tag}`,
      { timeoutMs: 12000 },
    );
    events.push(...(Array.isArray(batch) ? batch : []));
  }

  const picked: { market: GammaMarket; title: string }[] = [];
  const seen = new Set<string>();

  const ranked = events
    .map((ev) => ({ ev, title: ev.title ?? "", score: rankMacroQuestion(ev.title ?? "") }))
    .filter(({ title }) => isMacroQuestion(title))
    .sort((a, b) => b.score - a.score || (b.ev.markets?.[0]?.volume24hr ?? 0) - (a.ev.markets?.[0]?.volume24hr ?? 0));

  let fedKept = 0;
  for (const { ev, title } of ranked) {
    if (FED_RE.test(title) && fedKept >= 2) continue;

    const open = (ev.markets ?? []).filter((x) => !x.closed);
    if (open.length === 0) continue;

    /**
     * Multi-outcome events (e.g. "Fed Decision in September?") hold one market
     * per leg. Show the leg the market currently favours — picking by volume
     * instead surfaces heavily-traded tail outcomes sitting at 0%, which say
     * nothing about the expected result.
     */
    const probOf = (m: GammaMarket) => Number(parseJsonArray(m.outcomePrices)[0] ?? 0);
    const market = open.reduce((best, m) => (probOf(m) > probOf(best) ? m : best));

    const leg = open.length > 1 ? (market.groupItemTitle ?? market.question) : null;
    const fullTitle = [title || market.question || "Market", leg].filter(Boolean).join(" — ");

    if (seen.has(fullTitle)) continue;
    seen.add(fullTitle);
    if (FED_RE.test(title)) fedKept += 1;
    picked.push({ market, title: fullTitle });
    if (picked.length >= limit) break;
  }
  if (picked.length === 0) throw new Error("Polymarket: no open macro markets");

  const out = await Promise.all(
    picked.map(async ({ market, title }) => {
      const prices = parseJsonArray(market.outcomePrices);
      const probability = Number(prices[0] ?? 0) * 100;
      const tokenId = parseJsonArray(market.clobTokenIds)[0];

      let history: { date: string; value: number }[] = [];
      if (tokenId) {
        try {
          history = await polyHistory(tokenId);
        } catch {
          history = [];
        }
      }
      const first = history[0]?.value ?? probability;
      return {
        id: market.id,
        question: title,
        probability,
        url: market.slug ? `https://polymarket.com/event/${market.slug}` : "https://polymarket.com",
        volume24h: market.volume24hr ?? 0,
        history,
        changePct: first > 0 ? ((probability - first) / first) * 100 : 0,
      } satisfies PredictionMarket;
    }),
  );

  return out.filter((m) => Number.isFinite(m.probability));
}

// ---------- Kalshi ----------

const KALSHI = "https://api.elections.kalshi.com/trade-api/v2";

/** Macro series worth surfacing when Polymarket is unreachable. */
const KALSHI_SERIES = [
  "KXFEDDECISION",
  "KXUSCPIYEAR",
  "KXGDPYEAR",
  "KXFEDFUNDSYEAR",
  "KXRECSSNBER",
];

type KalshiMarket = {
  ticker: string;
  title?: string;
  yes_sub_title?: string;
  event_ticker?: string;
  last_price_dollars?: string;
  yes_bid_dollars?: string;
  previous_price_dollars?: string;
  volume_24h_fp?: string;
  volume_fp?: string;
};

function dollars(v: string | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function fetchKalshi(limit = 12): Promise<PredictionMarket[]> {
  const collected: KalshiMarket[] = [];

  for (const series of KALSHI_SERIES) {
    try {
      const res = await fetchJson<{ markets?: KalshiMarket[] }>(
        `${KALSHI}/markets?limit=20&status=open&series_ticker=${series}`,
        { timeoutMs: 12000 },
      );
      collected.push(...(res.markets ?? []));
    } catch {
      // series unavailable — keep going
    }
  }
  if (collected.length === 0) throw new Error("Kalshi: no open macro markets");

  return collected
    .sort((a, b) => dollars(b.volume_24h_fp) - dollars(a.volume_24h_fp))
    .slice(0, limit)
    .map((m) => {
      const price = dollars(m.last_price_dollars) || dollars(m.yes_bid_dollars);
      const prev = dollars(m.previous_price_dollars) || price;
      const probability = price * 100;
      return {
        id: m.ticker,
        question: [m.title, m.yes_sub_title].filter(Boolean).join(" — ") || m.ticker,
        probability,
        url: `https://kalshi.com/markets/${(m.event_ticker ?? m.ticker).toLowerCase()}`,
        volume24h: dollars(m.volume_24h_fp),
        // Kalshi's public endpoint exposes no candle history without auth,
        // so the card shows the daily move instead of a 30d curve.
        history: [],
        changePct: prev > 0 ? ((price - prev) / prev) * 100 : 0,
      } satisfies PredictionMarket;
    });
}

/** Polymarket first, Kalshi when it cannot be reached. */
export async function fetchPredictions(
  limit = 12,
): Promise<{ markets: PredictionMarket[]; source: PredictionSource }> {
  try {
    return { markets: await fetchPolymarket(limit), source: "polymarket" };
  } catch {
    return { markets: await fetchKalshi(limit), source: "kalshi" };
  }
}

// ---------- Fed decision probabilities (Interest Rates page) ----------

export type MeetingOdds = {
  /** Meeting date, ISO day. */
  date: string;
  cut: number;
  hold: number;
  hike: number;
  /** Expected change in basis points. */
  expectedBps: number;
  baseCase: "CUT" | "HOLD" | "HIKE";
};

const MONTHS: Record<string, number> = {
  JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
  JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
};

/** "KXFEDDECISION-27DEC-H25" -> the meeting month, plus the leg. */
function parseFedTicker(ticker: string): { key: string; date: string; leg: string } | null {
  const m = /^KXFEDDECISION-(\d{2})([A-Z]{3})-([A-Z]\d+)$/.exec(ticker);
  if (!m) return null;
  const [, yy, mon, leg] = m
  const month = MONTHS[mon]
  if (month == null) return null
  const year = 2000 + Number(yy)
  return { key: `${yy}${mon}`, date: new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10), leg }
}

/**
 * Market-implied FOMC outcome probabilities, per meeting.
 *
 * Kalshi splits each meeting into five contracts (cut >25, cut 25, hold,
 * hike 25, hike >25); they are aggregated here into cut / hold / hike plus an
 * expected move in basis points.
 */
export async function fetchFedOdds(): Promise<MeetingOdds[]> {
  const res = await fetchJson<{ markets?: KalshiMarket[] }>(
    `${KALSHI}/markets?limit=200&status=open&series_ticker=KXFEDDECISION`,
    { timeoutMs: 15000 },
  );
  const markets = res.markets ?? [];
  if (markets.length === 0) throw new Error("Kalshi: no FOMC markets");

  const byMeeting = new Map<string, { date: string; legs: Map<string, number> }>();
  for (const m of markets) {
    const parsed = parseFedTicker(m.ticker);
    if (!parsed) continue;
    const price = dollars(m.last_price_dollars) || dollars(m.yes_bid_dollars);
    const entry = byMeeting.get(parsed.key) ?? { date: parsed.date, legs: new Map() };
    entry.legs.set(parsed.leg, price);
    byMeeting.set(parsed.key, entry);
  }

  const out: MeetingOdds[] = [];
  for (const { date, legs } of byMeeting.values()) {
    const c50 = legs.get("C26") ?? 0;
    const c25 = legs.get("C25") ?? 0;
    const h0 = legs.get("H0") ?? 0;
    const h25 = legs.get("H25") ?? 0;
    const h50 = legs.get("H26") ?? 0;

    const total = c50 + c25 + h0 + h25 + h50;
    if (total <= 0) continue;
    const norm = (v: number) => (v / total) * 100;

    const cut = norm(c50) + norm(c25);
    const hold = norm(h0);
    const hike = norm(h25) + norm(h50);
    // >25bp legs are scored at 50bp, the modal size of an outsized move.
    const expectedBps =
      (norm(h25) * 25 + norm(h50) * 50 - norm(c25) * 25 - norm(c50) * 50) / 100;

    out.push({
      date,
      cut,
      hold,
      hike,
      expectedBps,
      baseCase: hold >= cut && hold >= hike ? "HOLD" : hike > cut ? "HIKE" : "CUT",
    });
  }

  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}
