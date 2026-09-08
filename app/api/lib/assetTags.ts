/**
 * Tags a headline with the instruments it is about.
 *
 * Pure string matching rather than anything clever: the point is that a
 * reader scanning the feed can filter to "things that move WTI" without the
 * tag ever claiming more than the words on the page support. A headline that
 * names nothing recognisable gets no tags, which is the honest outcome —
 * guessing a market from tone would put the wrong chip on the card.
 */

/** Tag ids are asset keys from api/lib/assets.ts, or bare currency codes. */
export type Tag = { id: string; label: string };

type Rule = { id: string; label: string; re: RegExp };

/**
 * Order matters only for readability; every rule is tested independently.
 *
 * Word boundaries throughout: "oil" must not fire on "Boiler", and "dow"
 * must not fire on "down" — the single most common false positive here.
 */
const RULES: Rule[] = [
  // --- Equity indices ---
  { id: "NDX", label: "Nasdaq", re: /\bnasdaq\b|\bndx\b/i },
  { id: "SPX", label: "S&P 500", re: /\bs&p\s?500\b|\bspx\b|\bs and p 500\b/i },
  { id: "DJI", label: "Dow", re: /\bdow jones\b|\bdow\b(?!n)|\bdjia?\b/i },
  { id: "CAC", label: "CAC 40", re: /\bcac\s?40\b/i },

  // --- Commodities ---
  { id: "GOLD", label: "Gold", re: /\bgold\b|\bbullion\b|\bxau\b/i },
  { id: "SILVER", label: "Silver", re: /\bsilver\b|\bxag\b/i },
  { id: "PLATINUM", label: "Platinum", re: /\bplatinum\b/i },
  {
    id: "WTI",
    label: "WTI",
    // "Oil" alone is the usual way a headline names crude.
    re: /\bwti\b|\bcrude\b|\boil\b|\bbrent\b|\bopec\b/i,
  },

  // --- Crypto ---
  { id: "BTC", label: "Bitcoin", re: /\bbitcoin\b|\bbtc\b/i },
  { id: "ETH", label: "Ethereum", re: /\bethereum\b|\beth\b/i },
  { id: "SOL", label: "Solana", re: /\bsolana\b/i },
  { id: "XRP", label: "XRP", re: /\bxrp\b|\bripple\b/i },
  { id: "DOGE", label: "Dogecoin", re: /\bdogecoin\b|\bdoge\b/i },

  // --- Currencies ---
  // Central banks count: a headline about the Fed is a headline about USD.
  { id: "USD", label: "USD", re: /\busd\b|\bdollar\b|\bgreenback\b|\bfed\b|\bfomc\b|\bfederal reserve\b/i },
  { id: "EUR", label: "EUR", re: /\beur\b|\beuro\b|\becb\b|\beurozone\b|\beuro area\b/i },
  { id: "JPY", label: "JPY", re: /\bjpy\b|\byen\b|\bboj\b|\bbank of japan\b/i },
  { id: "GBP", label: "GBP", re: /\bgbp\b|\bsterling\b|\bpound\b|\bboe\b|\bbank of england\b/i },
  { id: "CHF", label: "CHF", re: /\bchf\b|\bfranc\b|\bsnb\b/i },
  { id: "AUD", label: "AUD", re: /\baud\b|\baussie\b|\brba\b|\baustralian dollar\b/i },
  { id: "CAD", label: "CAD", re: /\bcad\b|\bloonie\b|\bboc\b|\bcanadian dollar\b/i },
  { id: "NZD", label: "NZD", re: /\bnzd\b|\bkiwi\b|\brbnz\b|\bnew zealand dollar\b/i },
];

/**
 * A pair named outright tags both its legs, so "EUR/USD slides" reaches a
 * reader filtering on either currency.
 */
const PAIR_RE = /\b([A-Z]{3})\s?\/\s?([A-Z]{3})\b/g;

const CURRENCIES = new Set(["USD", "EUR", "JPY", "GBP", "CHF", "AUD", "CAD", "NZD"]);

/** Cap so one wide-ranging headline cannot fill a card with chips. */
const MAX_TAGS = 4;

export function tagsFor(title: string): Tag[] {
  const found = new Map<string, Tag>();

  for (const rule of RULES) {
    if (rule.re.test(title)) found.set(rule.id, { id: rule.id, label: rule.label });
  }

  for (const m of title.matchAll(PAIR_RE)) {
    for (const leg of [m[1], m[2]]) {
      const code = leg.toUpperCase();
      if (CURRENCIES.has(code)) found.set(code, { id: code, label: code });
    }
  }

  return [...found.values()].slice(0, MAX_TAGS);
}

/** Every tag the feed can produce, for the filter control. */
export function allTags(): Tag[] {
  const seen = new Map<string, Tag>();
  for (const r of RULES) seen.set(r.id, { id: r.id, label: r.label });
  return [...seen.values()];
}

/**
 * Personal-finance advice columns, which several general market feeds carry
 * alongside their news.
 *
 * "I'm 84 and my wife is 77 — am I too old for Roth conversions?" is a fine
 * article and has no business on a macro desk. The tell is the first person
 * about one's own household, which market reporting essentially never uses;
 * a headline merely quoting someone saying "I" keeps its quotation marks
 * around the claim and does not match these.
 */
const ADVICE_RE =
  /\b(i'?m \d{2}\b|i am \d{2}\b|my (wife|husband|mother|father|grandmother|grandfather|son|daughter|sister|brother|in-laws?|boyfriend|girlfriend|late \w+)\b|should i\b|am i (too|still|being)\b|can i (afford|retire)\b|my \d{1,3}-year-old\b|dear (quentin|moneyist)\b|i (just|recently|inherited|quit|retired)\b|i (don'?t|do not) want\b|my (first|only|new) (baby|child|home|house|job)\b)/i;

/** False for headlines that are advice columns rather than market news. */
export function isMarketRelevant(title: string): boolean {
  return !ADVICE_RE.test(title);
}
