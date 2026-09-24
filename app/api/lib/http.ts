/**
 * HTTP helpers with in-memory TTL cache + stale-on-error fallback.
 * Server-side only. No external deps.
 */

type CacheEntry = { value: unknown; ts: number };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

/**
 * Cache ceiling. Input-keyed procedures (asset x range x years) multiply keys,
 * so the map is bounded and evicts in insertion order — oldest first.
 */
const MAX_ENTRIES = 500;

/**
 * Windows rather than Linux on purpose. Yahoo answers any `X11; Linux x86_64`
 * User-Agent with 429 on the very first request — a freshly minted Linux UA
 * that has never been used is refused just as fast as a heavily used one,
 * while the Windows and macOS equivalents pass repeatedly. Practically no real
 * Yahoo Finance traffic comes from Linux desktops, so it reads as a bot.
 */
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

type FetchOpts = {
  timeoutMs?: number;
  headers?: Record<string, string>;
  method?: string;
  body?: string;
};

/** Shared transport: abort-based timeout + browser UA. */
async function fetchRaw(
  url: string,
  accept: string,
  opts: FetchOpts = {},
): Promise<Response> {
  const timeoutMs = opts.timeoutMs ?? 8000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: opts.method ?? "GET",
      signal: ctrl.signal,
      body: opts.body,
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: accept,
        ...(opts.headers ?? {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJson<T>(url: string, opts: FetchOpts = {}): Promise<T> {
  const res = await fetchRaw(url, "application/json", opts);
  const text = await res.text();
  /**
   * Yahoo answers a burst with HTTP 200 whose body is the bare string
   * "Too Many Requests", so the status check above lets it through and the
   * failure only surfaces further down as an opaque JSON syntax error. Naming
   * it here keeps the cause visible in logs and in the thrown message.
   */
  const head = text.trimStart();
  if (!head.startsWith("{") && !head.startsWith("[")) {
    throw new Error(`Non-JSON response from ${url}: ${head.slice(0, 80)}`);
  }
  return JSON.parse(text) as T;
}

/** Text sources: CSV (FRED), RSS/XML (news, Treasury). */
export async function fetchText(url: string, opts: FetchOpts = {}): Promise<string> {
  const res = await fetchRaw(url, "text/plain,text/csv,application/xml,*/*", opts);
  return await res.text();
}

/** Binary sources: zipped spreadsheets (BoE yield curves). */
export async function fetchBuffer(url: string, opts: FetchOpts = {}): Promise<Buffer> {
  const res = await fetchRaw(url, "application/zip,application/octet-stream,*/*", opts);
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Exponential backoff for flaky public endpoints.
 * Public data APIs rate-limit aggressively (ForexFactory returns 429 on burst),
 * so a couple of spaced retries turn a transient failure into a hit.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { attempts?: number; baseMs?: number } = {},
): Promise<T> {
  const { attempts = 3, baseMs = 250 } = opts;
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, baseMs * Math.pow(2, i)));
      }
    }
  }
  throw lastErr;
}

/**
 * Concurrency-limited map.
 *
 * Pages like Asset Correlation need 30+ symbols at once; firing those in
 * parallel gets the process rate-limited (Yahoo answers "Too Many Requests"),
 * so requests are windowed instead.
 */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = cursor++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
    }
  });

  await Promise.all(workers);
  return out;
}

/** Stable cache key for input-varying procedures: 'assets:overview:{"range":"30D"}'. */
export function cacheKey(prefix: string, input: unknown): string {
  if (input == null) return prefix;
  if (typeof input !== "object") return `${prefix}:${String(input)}`;
  const obj = input as Record<string, unknown>;
  const sorted = Object.keys(obj)
    .sort()
    .map((k) => `${k}=${Array.isArray(obj[k]) ? (obj[k] as unknown[]).join("|") : String(obj[k])}`)
    .join(",");
  return `${prefix}:${sorted}`;
}

/**
 * cached(key, ttlMs, fetcher): returns a fresh cached value, else calls fetcher.
 *
 * Concurrent callers on a cold or expired key share one in-flight Promise.
 * An expired hit is returned immediately (stale: true) while a background
 * refresh runs — stale-while-revalidate. On fetcher error, the last known
 * value is returned as stale if any, else the error is rethrown.
 */
export async function cached<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
): Promise<{ data: T; stale: boolean; updatedAt: number }> {
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && now - hit.ts < ttlMs) {
    return { data: hit.value as T, stale: false, updatedAt: hit.ts };
  }

  const refresh = (): Promise<T> => {
    const pending = inflight.get(key);
    if (pending) return pending as Promise<T>;
    const p = (async () => {
      const value = await fetcher();
      const ts = Date.now();
      if (!cache.has(key) && cache.size >= MAX_ENTRIES) {
        const oldest = cache.keys().next();
        if (!oldest.done) cache.delete(oldest.value);
      }
      cache.set(key, { value, ts });
      return value;
    })().finally(() => {
      inflight.delete(key);
    });
    inflight.set(key, p);
    return p;
  };

  if (hit) {
    void refresh().catch(() => {
      /* keep serving the stale hit */
    });
    return { data: hit.value as T, stale: true, updatedAt: hit.ts };
  }

  const value = await refresh();
  const entry = cache.get(key);
  return { data: value, stale: false, updatedAt: entry?.ts ?? Date.now() };
}

/** Test helper: drop in-memory entries and in-flight waiters. */
export function clearHttpCache(): void {
  cache.clear();
  inflight.clear();
}








