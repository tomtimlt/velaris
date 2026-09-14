/**
 * MyFXBook Community Outlook — live retail long/short positioning.
 *
 * Primary: the official JSON API (login + get-community-outlook). That path
 * is not Cloudflare-gated, but needs MYFXBOOK_EMAIL / MYFXBOOK_PASSWORD
 * (free accounts: 100 outlook calls / 24h). Sessions are IP-bound, so login
 * happens inside the same fetch as the outlook pull.
 *
 * Fallback: parse the public /community/outlook HTML when the API is not
 * configured. Datacenter IPs are often blocked; a durable snapshot then
 * covers the next few hours.
 */
import { env } from "./env";
import { fetchText } from "./http";
import { durableStore } from "./durableStore";

const API = "https://www.myfxbook.com/api";
const OUTLOOK_PAGE = "https://www.myfxbook.com/community/outlook";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const OUTLOOK_TTL_MS = 15 * 60_000;
const STALE_MS = 6 * 60 * 60_000;
const HISTORY_CAP = 180;

/** Catalogue keys whose MyFXBook symbol is not the same string. */
export const MYFX_ALIAS: Record<string, string> = {
  GOLD: "XAUUSD",
  SILVER: "XAGUSD",
  PLATINUM: "XPTUSD",
  BTC: "BTCUSD",
  ETH: "ETHUSD",
  NATGAS: "XNGUSD",
};

export type OutlookSource = "api" | "html" | "cache";

export type OutlookSymbol = {
  name: string;
  longPct: number;
  shortPct: number;
  longVolume: number;
  shortVolume: number;
  longPositions: number;
  shortPositions: number;
};

export type OutlookPoint = { date: string; longPct: number };

export type OutlookBook = {
  source: OutlookSource;
  updatedAt: number;
  symbols: OutlookSymbol[];
  byKey: Map<string, OutlookSymbol>;
  history: Record<string, OutlookPoint[]>;
};

type Stored = {
  updatedAt: number;
  symbols: OutlookSymbol[];
  history: Record<string, OutlookPoint[]>;
};

type ApiEnvelope = {
  error?: boolean;
  message?: string;
  session?: string;
  symbols?: ApiSymbol[];
};

type ApiSymbol = {
  name?: string;
  shortPercentage?: number;
  longPercentage?: number;
  shortVolume?: number;
  longVolume?: number;
  longPositions?: number;
  shortPositions?: number;
};

const store = durableStore<Stored>("myfxbook-outlook.json", () => ({
  updatedAt: 0,
  symbols: [],
  history: {},
}));

let mem: { book: OutlookBook; ts: number } | null = null;
let memFail: { err: Error; ts: number } | null = null;
let inflight: Promise<OutlookBook> | null = null;
let sessionCache: string | null = null;

export function myfxSymbolFor(key: string): string {
  const compact = key.replace("/", "").toUpperCase();
  return MYFX_ALIAS[compact] ?? compact;
}

export function myfxbookConfigured(): boolean {
  if (env.myfxbookSession) return true;
  return Boolean(env.myfxbookEmail && env.myfxbookPassword);
}

/**
 * Volume share when both legs are present; otherwise the published
 * percentages renormalised so they sum to 100.
 */
export function longShare(
  longPct: number,
  shortPct: number,
  longVolume = 0,
  shortVolume = 0,
): number {
  if (longVolume + shortVolume > 0) {
    return (longVolume / (longVolume + shortVolume)) * 100;
  }
  const sum = longPct + shortPct;
  if (sum > 0) return (longPct / sum) * 100;
  return 50;
}

export function indexSymbols(symbols: OutlookSymbol[]): Map<string, OutlookSymbol> {
  const byKey = new Map<string, OutlookSymbol>();
  for (const s of symbols) byKey.set(s.name, s);
  for (const [ours, theirs] of Object.entries(MYFX_ALIAS)) {
    const hit = byKey.get(theirs);
    if (hit) byKey.set(ours, hit);
  }
  return byKey;
}

export function lookupSymbol(book: Pick<OutlookBook, "byKey">, key: string): OutlookSymbol | undefined {
  return book.byKey.get(key) ?? book.byKey.get(myfxSymbolFor(key));
}

export function historyOf(history: Record<string, OutlookPoint[]>, key: string): OutlookPoint[] {
  return history[key] ?? history[myfxSymbolFor(key)] ?? [];
}

/** Prior z for a single snapshot: 12pp is a typical retail swing. */
export function retailZ(longPct: number): number {
  return (longPct - 50) / 12;
}

export function mergeHistory(
  prev: Record<string, OutlookPoint[]>,
  symbols: OutlookSymbol[],
  day: string,
  cap = HISTORY_CAP,
): Record<string, OutlookPoint[]> {
  const next: Record<string, OutlookPoint[]> = {};
  for (const [k, pts] of Object.entries(prev)) next[k] = pts.slice();
  for (const s of symbols) {
    const pts = next[s.name] ? next[s.name].slice() : [];
    const last = pts[pts.length - 1];
    if (last && last.date === day) last.longPct = s.longPct;
    else pts.push({ date: day, longPct: s.longPct });
    next[s.name] = pts.length > cap ? pts.slice(pts.length - cap) : pts;
  }
  return next;
}

export function parseOutlookApi(payload: ApiEnvelope): OutlookSymbol[] {
  if (payload.error) {
    throw new Error(payload.message?.trim() || "MyFXBook API error");
  }
  const symbols = (payload.symbols ?? []).map(fromApiSymbol).filter((s) => s.name.length > 0);
  if (symbols.length === 0) throw new Error("MyFXBook API: empty outlook");
  return symbols;
}

export function parseOutlookHtml(html: string): OutlookSymbol[] {
  if (/you have been blocked|just a moment|cf-browser-verification/i.test(html)) {
    throw new Error("MyFXBook blocked the HTML scrape (Cloudflare)");
  }
  const fromPopover = parsePopovers(html);
  if (fromPopover.length > 0) return fromPopover;
  const fromBars = parseProgressBars(html);
  if (fromBars.length > 0) return fromBars;
  throw new Error("MyFXBook HTML: no outlook rows");
}

function fromApiSymbol(raw: ApiSymbol): OutlookSymbol {
  const longPct = Number(raw.longPercentage) || 0;
  const shortPct = Number(raw.shortPercentage) || 0;
  const longVolume = Number(raw.longVolume) || 0;
  const shortVolume = Number(raw.shortVolume) || 0;
  const share = longShare(longPct, shortPct, longVolume, shortVolume);
  return {
    name: String(raw.name ?? "").trim().toUpperCase(),
    longPct: share,
    shortPct: 100 - share,
    longVolume,
    shortVolume,
    longPositions: Number(raw.longPositions) || 0,
    shortPositions: Number(raw.shortPositions) || 0,
  };
}

function num(raw: string): number {
  const n = Number(raw.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function parsePopovers(html: string): OutlookSymbol[] {
  const re =
    /<td rowspan="2">\s*([A-Z0-9]+)\s*<\/td>\s*<td>\s*Short\s*<\/td>\s*<td[^>]*>\s*([\d.]+)\s*%\s*<\/td>\s*<td[^>]*>\s*([\d.,]+)\s*lots\s*<\/td>\s*<td[^>]*>\s*([\d,]+)\s*<\/td>[\s\S]*?<td>\s*Long\s*<\/td>\s*<td[^>]*>\s*([\d.]+)\s*%\s*<\/td>\s*<td[^>]*>\s*([\d.,]+)\s*lots\s*<\/td>\s*<td[^>]*>\s*([\d,]+)\s*<\/td>/gi;
  const out: OutlookSymbol[] = [];
  for (const m of html.matchAll(re)) {
    const shortPct = num(m[2]);
    const shortVolume = num(m[3]);
    const shortPositions = num(m[4]);
    const longPct = num(m[5]);
    const longVolume = num(m[6]);
    const longPositions = num(m[7]);
    const share = longShare(longPct, shortPct, longVolume, shortVolume);
    out.push({
      name: m[1].toUpperCase(),
      longPct: share,
      shortPct: 100 - share,
      longVolume,
      shortVolume,
      longPositions,
      shortPositions,
    });
  }
  return out;
}

function parseProgressBars(html: string): OutlookSymbol[] {
  const re =
    /symbolname="([A-Z0-9]+)"[\s\S]{0,1200}?progress-bar-danger"[^>]*width:\s*([\d.]+)%[\s\S]{0,400}?progress-bar-success"[^>]*width:\s*([\d.]+)%/gi;
  const out: OutlookSymbol[] = [];
  for (const m of html.matchAll(re)) {
    const shortPct = num(m[2]);
    const longPct = num(m[3]);
    const share = longShare(longPct, shortPct);
    out.push({
      name: m[1].toUpperCase(),
      longPct: share,
      shortPct: 100 - share,
      longVolume: 0,
      shortVolume: 0,
      longPositions: 0,
      shortPositions: 0,
    });
  }
  return out;
}

function buildBook(
  source: OutlookSource,
  symbols: OutlookSymbol[],
  history: Record<string, OutlookPoint[]>,
  updatedAt = Date.now(),
): OutlookBook {
  return { source, updatedAt, symbols, byKey: indexSymbols(symbols), history };
}

async function apiGet(path: string, params: Record<string, string>): Promise<ApiEnvelope> {
  const url = `${API}/${path}?${new URLSearchParams(params)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const head = text.trimStart();
    if (!head.startsWith("{") && !head.startsWith("[")) {
      throw new Error(`non-JSON response: ${head.slice(0, 60)}`);
    }
    return JSON.parse(text) as ApiEnvelope;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`MyFXBook ${path} timed out`);
    }
    throw new Error(`MyFXBook ${path}: ${msg}`);
  } finally {
    clearTimeout(timer);
  }
}

async function login(): Promise<string> {
  if (!env.myfxbookEmail || !env.myfxbookPassword) {
    throw new Error("MyFXBook session expired; set MYFXBOOK_EMAIL and MYFXBOOK_PASSWORD");
  }
  const payload = await apiGet("login.json", {
    email: env.myfxbookEmail,
    password: env.myfxbookPassword,
  });
  if (payload.error || !payload.session) {
    throw new Error(payload.message?.trim() || "MyFXBook login failed");
  }
  sessionCache = payload.session;
  return payload.session;
}

async function pullOutlook(session: string): Promise<OutlookSymbol[]> {
  const payload = await apiGet("get-community-outlook.json", { session });
  return parseOutlookApi(payload);
}

function isInvalidSession(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /invalid session/i.test(msg);
}

async function fetchFromApi(): Promise<OutlookSymbol[]> {
  let session = sessionCache || env.myfxbookSession;
  if (!session) session = await login();
  try {
    return await pullOutlook(session);
  } catch (err) {
    if (!isInvalidSession(err)) throw err;
    sessionCache = null;
    session = await login();
    return pullOutlook(session);
  }
}

async function fetchFromHtml(): Promise<OutlookSymbol[]> {
  const html = await fetchText(OUTLOOK_PAGE, {
    timeoutMs: 20_000,
    headers: { Referer: "https://www.myfxbook.com/", "Accept-Language": "en-US,en;q=0.9" },
  });
  return parseOutlookHtml(html);
}

async function fetchLive(): Promise<{ symbols: OutlookSymbol[]; source: "api" | "html" }> {
  const errors: string[] = [];
  if (myfxbookConfigured()) {
    try {
      return { symbols: await fetchFromApi(), source: "api" };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }
  try {
    return { symbols: await fetchFromHtml(), source: "html" };
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }
  throw new Error(errors.join("; ") || "MyFXBook outlook unavailable");
}

async function remember(symbols: OutlookSymbol[], source: "api" | "html"): Promise<OutlookBook> {
  const day = new Date().toISOString().slice(0, 10);
  const now = Date.now();
  try {
    const history = await store.mutate((s) => {
      s.updatedAt = now;
      s.symbols = symbols;
      s.history = mergeHistory(s.history, symbols, day);
      return s.history;
    });
    return buildBook(source, symbols, history, now);
  } catch {
    return buildBook(source, symbols, mergeHistory({}, symbols, day), now);
  }
}

async function loadOutlook(): Promise<OutlookBook> {
  const stored = await store.load().catch(() => null);
  if (stored && stored.symbols.length > 0 && Date.now() - stored.updatedAt < OUTLOOK_TTL_MS) {
    return buildBook("cache", stored.symbols, stored.history, stored.updatedAt);
  }
  try {
    const live = await fetchLive();
    return await remember(live.symbols, live.source);
  } catch (err) {
    if (stored && stored.symbols.length > 0 && Date.now() - stored.updatedAt < STALE_MS) {
      return buildBook("cache", stored.symbols, stored.history, stored.updatedAt);
    }
    throw err;
  }
}

export async function fetchCommunityOutlook(): Promise<OutlookBook> {
  if (mem && Date.now() - mem.ts < OUTLOOK_TTL_MS) return mem.book;
  if (memFail && Date.now() - memFail.ts < OUTLOOK_TTL_MS) throw memFail.err;
  if (inflight) return inflight;
  inflight = loadOutlook()
    .then((book) => {
      mem = { book, ts: Date.now() };
      memFail = null;
      return book;
    })
    .catch((err) => {
      memFail = { err: err instanceof Error ? err : new Error(String(err)), ts: Date.now() };
      throw memFail.err;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Test helper: drop the in-process session and outlook memo. */
export function resetMyfxbookCache(): void {
  mem = null;
  memFail = null;
  inflight = null;
  sessionCache = null;
}
