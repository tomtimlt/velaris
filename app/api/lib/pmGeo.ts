/**
 * Polymarket events pinned on a country centroid when the question names one.
 */
import { countriesIn, countryByIso2, type Country } from "./countries";
import { fetchPredictions, type PredictionMarket, type PredictionSource } from "./predictions";

export type PmDomain = "macro" | "geopolitical" | "elections" | "energy" | "trade" | "crypto";

export type PmGeoEvent = {
  id: string;
  question: string;
  probability: number;
  volume24h: number;
  movePp: number;
  domain: PmDomain | null;
  url: string;
  countries: { iso2: string; name: string }[];
  lon: number;
  lat: number;
  history: { date: string; value: number }[];
};

const IMPLICIT: { re: RegExp; iso2: string }[] = [
  { re: /\b(fed|fomc|powell|treasury|white house)\b/i, iso2: "US" },
  { re: /\b(ecb|lagarde|eurozone|euro zone)\b/i, iso2: "DE" },
  { re: /\b(boj|bank of japan)\b/i, iso2: "JP" },
  { re: /\b(boe|bank of england|gilt)\b/i, iso2: "GB" },
  { re: /\b(pboc|yuan|renminbi)\b/i, iso2: "CN" },
  { re: /\b(opec|brent|wti|hormuz)\b/i, iso2: "SA" },
];

function implicitCountry(question: string): Country | undefined {
  for (const row of IMPLICIT) {
    if (row.re.test(question)) return countryByIso2(row.iso2);
  }
  return undefined;
}

function pinCountry(named: Country[], fallback: Country | undefined): Country | undefined {
  if (named.length === 0) return fallback;
  return named.find((c) => c.iso2 !== "US") ?? named[0];
}

const DOMAIN_RE: { domain: PmDomain; re: RegExp }[] = [
  { domain: "elections", re: /\b(election|vote|ballot|president|parliament)\b/i },
  { domain: "energy", re: /\b(oil|brent|wti|opec|gas|lng|hormuz|nuclear)\b/i },
  { domain: "trade", re: /\b(tariff|sanction|trade war|wto|export)\b/i },
  { domain: "crypto", re: /\b(bitcoin|crypto|ethereum)\b/i },
  { domain: "geopolitical", re: /\b(war|ceasefire|invade|taiwan|ukraine|iran|gaza|israel|china)\b/i },
  { domain: "macro", re: /\b(fed|fomc|cpi|gdp|recession|rate|inflation)\b/i },
];

function domainOf(q: string): PmDomain | null {
  for (const d of DOMAIN_RE) if (d.re.test(q)) return d.domain;
  return null;
}

function movePp(m: PredictionMarket): number {
  if (m.history.length < 2) return Math.abs(m.changePct);
  const dayAgo = m.history[m.history.length - 2]?.value ?? m.probability;
  return Math.abs(m.probability - dayAgo);
}

function slimHistory(history: { date: string; value: number }[], n = 36) {
  if (history.length <= n) return history;
  const out: { date: string; value: number }[] = [];
  for (let i = 0; i < n; i++) {
    out.push(history[Math.round((i * (history.length - 1)) / (n - 1))]);
  }
  return out;
}

export async function fetchPmGeo(): Promise<{ events: PmGeoEvent[]; source: PredictionSource }> {
  const { markets, source } = await fetchPredictions(48);
  const events: PmGeoEvent[] = [];
  for (const m of markets) {
    const named = countriesIn(m.question).slice(0, 3);
    const primary = pinCountry(named, implicitCountry(m.question));
    if (!primary) continue;
    const countries = named.length > 0 ? named : [primary];
    events.push({
      id: m.id,
      question: m.question,
      probability: m.probability,
      volume24h: m.volume24h,
      movePp: movePp(m),
      domain: domainOf(m.question),
      url: m.url,
      countries: countries.map((c) => ({ iso2: c.iso2, name: c.name })),
      lon: primary.lon,
      lat: primary.lat,
      history: slimHistory(m.history ?? []),
    });
  }
  return { events, source };
}
