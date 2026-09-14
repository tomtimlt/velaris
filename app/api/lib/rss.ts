/**
 * RSS/Atom fetching + parsing.
 *
 * Shared by the header ticker and the Market Live squawk. Hand-rolled rather
 * than pulling an XML parser: these feeds are well-formed enough and the
 * dependency is not worth it.
 */
import { fetchText } from "./http";

export type FeedItem = {
  title: string;
  url: string;
  /** ISO timestamp. */
  ts: string;
  source: string;
  urgent: boolean;
  /** Short decoded description, used when the title names no country. */
  summary?: string;
};

/** Headlines that move markets on release. */
export const URGENT_RE =
  /\b(breaking|urgent|fed|fomc|ecb|boe|boj|cpi|inflation|payrolls|nfp|rate (cut|hike|decision)|strike|attack|ceasefire|default|crash|opec|tariff|recession)\b/i;

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&#39;": "'",
  "&#039;": "'",
  "&nbsp;": " ",
};

function decode(s: string): string {
  return (
    s
      // Feeds double-encode, so entities can survive one pass (&amp;#x2019;).
      .replace(/&amp;(#[0-9a-fx]+;|[a-z]+;)/gi, "&$1")
      .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
        String.fromCodePoint(parseInt(hex, 16)),
      )
      .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
      .replace(/&[a-z]+;/gi, (m) => ENTITIES[m.toLowerCase()] ?? m)
      .replace(/<[^>]+>/g, "")
      .trim()
  );
}

function pick(block: string, tag: string): string | undefined {
  const cdata = new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>`).exec(block);
  if (cdata) return cdata[1];
  const plain = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(block);
  return plain?.[1];
}

/** Parses `<item>` (RSS) and `<entry>` (Atom) blocks. */
export function parseFeed(xml: string, source: string, limit = 40): FeedItem[] {
  const items: FeedItem[] = [];
  const blockRe = /<(item|entry)[\s>][\s\S]*?<\/\1>|<(item|entry)>[\s\S]*?<\/\2>/g;
  let m: RegExpExecArray | null;

  while ((m = blockRe.exec(xml)) && items.length < limit) {
    const block = m[0];
    const rawTitle = pick(block, "title");
    if (!rawTitle) continue;
    const title = decode(rawTitle);
    if (!title) continue;

    let url = pick(block, "link")?.trim() ?? "";
    if (!url) {
      url = /<link[^>]*href="([^"]+)"/.exec(block)?.[1] ?? "#";
    }

    const pub = pick(block, "pubDate") ?? pick(block, "published") ?? pick(block, "updated");
    const parsed = pub ? new Date(pub.trim()) : null;

    const rawDesc = pick(block, "description") ?? pick(block, "summary");
    const summary = rawDesc ? decode(rawDesc).slice(0, 280) : undefined;

    items.push({
      title,
      url: decode(url) || "#",
      ts: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : new Date().toISOString(),
      source,
      urgent: URGENT_RE.test(title),
      summary,
    });
  }
  return items;
}

export type FeedSpec = { url: string; source: string };

/**
 * Fetches feeds in parallel, merges and de-duplicates by title, newest first.
 * A feed that fails is skipped — the merge is what makes the squawk resilient.
 */
export async function fetchFeeds(feeds: FeedSpec[], limitPerFeed = 40): Promise<FeedItem[]> {
  const results = await Promise.all(
    feeds.map(async (f) => {
      try {
        const xml = await fetchText(f.url, { timeoutMs: 7000 });
        return parseFeed(xml, f.source, limitPerFeed);
      } catch {
        return [] as FeedItem[];
      }
    }),
  );

  const seen = new Set<string>();
  const merged: FeedItem[] = [];
  for (const item of results.flat()) {
    const key = item.title.toLowerCase().slice(0, 90);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  merged.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  if (merged.length === 0) throw new Error("All RSS feeds unavailable");
  return merged;
}

/** Fast-moving headline feeds — the squawk. */
export const SQUAWK_FEEDS: FeedSpec[] = [
  { url: "https://www.forexlive.com/feed/news", source: "investingLive" },
  { url: "https://www.fxstreet.com/rss/news", source: "FXStreet" },
  { url: "https://www.investing.com/rss/news_301.rss", source: "Investing" },
  { url: "https://www.cnbc.com/id/100003114/device/rss/rss.html", source: "CNBC" },
  { url: "https://feeds.content.dowjones.io/public/rss/mw_topstories", source: "MarketWatch" },
];

/** Slower, headline-quality feeds — the top ticker. */
export const TICKER_FEEDS: FeedSpec[] = [
  { url: "https://www.cnbc.com/id/100003114/device/rss/rss.html", source: "CNBC" },
  { url: "https://feeds.content.dowjones.io/public/rss/mw_topstories", source: "MarketWatch" },
];

/** Central-bank and IFI press — the Articles "Banks" tab. */
export const BANK_FEEDS: FeedSpec[] = [
  { url: "https://www.federalreserve.gov/feeds/press_all.xml", source: "Fed" },
  { url: "https://www.ecb.europa.eu/rss/press.html", source: "ECB" },
  { url: "https://www.bankofengland.co.uk/rss/news", source: "BoE" },
  { url: "https://www.bis.org/doclist/all_pressrels.rss", source: "BIS" },
  { url: "https://www.imf.org/en/News/Rss?language=eng", source: "IMF" },
  { url: "https://www.rba.gov.au/rss/rss-cb-media-releases.xml", source: "RBA" },
  { url: "https://www.bankofcanada.ca/content/feed/?post_type=press", source: "BoC" },
];

/** World desks — denser country coverage than the FX squawk alone. */
export const WORLD_FEEDS: FeedSpec[] = [
  { url: "https://feeds.bbci.co.uk/news/world/rss.xml", source: "BBC World" },
  { url: "https://www.aljazeera.com/xml/rss/all.xml", source: "Al Jazeera" },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml", source: "NYT World" },
  { url: "https://www.theguardian.com/world/rss", source: "Guardian" },
];
