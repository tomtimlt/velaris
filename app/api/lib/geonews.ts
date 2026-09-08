/**
 * Geolocated news for the Monitor NEWS layer.
 *
 * Importance is a five-rung scale derived from headline keywords, floored
 * by the existing RSS `urgent` flag. Origin is the first country named in
 * the title; remaining countries become mention targets for the arcs.
 */
import { fetchFeeds, SQUAWK_FEEDS, TICKER_FEEDS, WORLD_FEEDS, type FeedItem } from "./rss";
import { countriesIn, countryByIso2, type Country } from "./countries";

export type Importance = "critical" | "high" | "medium" | "low" | "info";

export const IMPORTANCE_RANK: Record<Importance, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

const CRITICAL_RE =
  /\b(strike|attack|invasion|invade|ceasefire|default|evacuation|evacuate|nuclear|assassination|coup|missile|airstrike|bombard|warship|blockade)\b/i;
const HIGH_RE =
  /\b(fed|fomc|ecb|boe|boj|cpi|payrolls|nfp|tariff|sanctions?|war|opec|recession|rate (cut|hike|decision)|hostage|cease.?fire)\b/i;
const MEDIUM_RE =
  /\b(inflation|gdp|unemploy|jobs|yield|dollar|oil|crude|gas|debt|election|vote|protest|storm|quake|earthquake)\b/i;

export function importanceOf(title: string, urgent: boolean): Importance {
  if (CRITICAL_RE.test(title)) return "critical";
  if (HIGH_RE.test(title) || urgent) return "high";
  if (MEDIUM_RE.test(title)) return "medium";
  return "info";
}

export type GeoArticle = {
  id: string;
  title: string;
  url: string;
  ts: string;
  source: string;
  importance: Importance;
  originIso2: string | null;
  mentionIso2: string[];
};

export type NewsPoint = {
  iso2: string;
  name: string;
  lon: number;
  lat: number;
  count: number;
  importance: Importance;
};

export type NewsArc = {
  from: string;
  to: string;
  fromName: string;
  toName: string;
  count: number;
  avgRank: number;
  lon1: number;
  lat1: number;
  lon2: number;
  lat2: number;
  articles: GeoArticle[];
};

export type GeoNews = {
  articles: GeoArticle[];
  points: NewsPoint[];
  arcs: NewsArc[];
};

const RESEARCH_FEEDS = [
  ...SQUAWK_FEEDS,
  ...TICKER_FEEDS.filter((t) => !SQUAWK_FEEDS.some((s) => s.url === t.url)),
  ...WORLD_FEEDS.filter((t) => !SQUAWK_FEEDS.some((s) => s.url === t.url)),
];

function countriesOf(item: FeedItem): Country[] {
  const titled = countriesIn(item.title);
  if (titled.length > 0) return titled;
  if (!item.summary) return [];
  return countriesIn(item.summary).slice(0, 3);
}

function toArticle(item: FeedItem): GeoArticle {
  const countries = countriesOf(item);
  const origin = countries[0] ?? null;
  const mentions = countries.slice(1);
  return {
    id: `${item.source}-${item.ts}-${item.title.slice(0, 40)}`,
    title: item.title,
    url: item.url,
    ts: item.ts,
    source: item.source,
    importance: importanceOf(item.title, item.urgent),
    originIso2: origin?.iso2 ?? null,
    mentionIso2: mentions.map((c) => c.iso2),
  };
}

function maxImportance(ranks: number[]): Importance {
  const m = Math.max(0, ...ranks);
  if (m >= 4) return "critical";
  if (m >= 3) return "high";
  if (m >= 2) return "medium";
  if (m >= 1) return "low";
  return "info";
}

export function projectGeoNews(items: FeedItem[], windowHours: number, keep: Importance[]): GeoNews {
  const cutoff = Date.now() - windowHours * 3600_000;
  const allowed = new Set(keep);
  const articles = items
    .map(toArticle)
    .filter((a) => Date.parse(a.ts) >= cutoff && allowed.has(a.importance));

  const byIso = new Map<string, { country: Country; ranks: number[]; count: number }>();
  const arcMap = new Map<string, { from: Country; to: Country; articles: GeoArticle[] }>();

  const bump = (country: Country, rank: number) => {
    const bucket = byIso.get(country.iso2) ?? { country, ranks: [], count: 0 };
    bucket.ranks.push(rank);
    bucket.count += 1;
    byIso.set(country.iso2, bucket);
  };

  for (const a of articles) {
    if (!a.originIso2) continue;
    const origin = countryByIso2(a.originIso2);
    if (!origin) continue;
    bump(origin, IMPORTANCE_RANK[a.importance]);

    for (const iso of a.mentionIso2) {
      const dest = countryByIso2(iso);
      if (!dest || dest.iso2 === origin.iso2) continue;
      bump(dest, IMPORTANCE_RANK[a.importance]);
      const key = `${origin.iso2}->${dest.iso2}`;
      const arc = arcMap.get(key) ?? { from: origin, to: dest, articles: [] };
      arc.articles.push(a);
      arcMap.set(key, arc);
    }
  }

  const points: NewsPoint[] = [...byIso.values()].map((b) => ({
    iso2: b.country.iso2,
    name: b.country.name,
    lon: b.country.lon,
    lat: b.country.lat,
    count: b.count,
    importance: maxImportance(b.ranks),
  }));

  const arcs: NewsArc[] = [...arcMap.values()].map((a) => {
    const ranks = a.articles.map((x) => IMPORTANCE_RANK[x.importance]);
    const avg = ranks.reduce((s, n) => s + n, 0) / ranks.length;
    return {
      from: a.from.iso2,
      to: a.to.iso2,
      fromName: a.from.name,
      toName: a.to.name,
      count: a.articles.length,
      avgRank: avg,
      lon1: a.from.lon,
      lat1: a.from.lat,
      lon2: a.to.lon,
      lat2: a.to.lat,
      articles: a.articles
        .slice()
        .sort((x, y) => IMPORTANCE_RANK[y.importance] - IMPORTANCE_RANK[x.importance] || Date.parse(y.ts) - Date.parse(x.ts)),
    };
  });

  return { articles, points, arcs };
}

export async function fetchGeoNewsItems(): Promise<FeedItem[]> {
  return fetchFeeds(RESEARCH_FEEDS, 80);
}

export async function fetchGeoNews(windowHours: number, keep: Importance[]): Promise<GeoNews> {
  const items = await fetchGeoNewsItems();
  return projectGeoNews(items, windowHours, keep);
}
