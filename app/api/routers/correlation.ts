/**
 * Asset Correlation — Pearson correlation of daily returns against a base asset.
 * Source: Yahoo Finance daily closes.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { fetchHistories } from "../lib/history";
import { assetByKey, rangeToken, WINDOW_DAYS, coreAssets } from "../lib/assets";

const MIN = 60_000;

const Input = z.object({
  base: z.string().default("SILVER"),
  range: z.enum(["30D", "90D", "1Y"]).default("90D"),
});

/** Pearson correlation over paired samples. */
function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 3) return 0;
  let sa = 0;
  let sb = 0;
  for (let i = 0; i < n; i++) {
    sa += a[i];
    sb += b[i];
  }
  const ma = sa / n;
  const mb = sb / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma;
    const xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  const den = Math.sqrt(da * db);
  return den === 0 ? 0 : num / den;
}

/** Returns keyed by date so assets with different holidays still align. */
function returnsByDate(dates: string[], closes: number[]): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 1; i < closes.length; i++) {
    const prev = closes[i - 1];
    if (!prev) continue;
    out.set(dates[i], ((closes[i] - prev) / prev) * 100);
  }
  return out;
}

async function computeCorrelation(baseKey: string, range: string) {
  const base = assetByKey(baseKey);
  if (!base) throw new Error(`Unknown asset ${baseKey}`);

  const days = WINDOW_DAYS[range] ?? 90;
  const histories = await fetchHistories(
    coreAssets().map((a) => a.key),
    rangeToken(days),
    days,
  );

  const cutoff = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const returns = new Map<string, Map<string, number>>();
  for (const asset of coreAssets()) {
    const h = histories[asset.key];
    if (!h) continue;
    const keep = h.dates.map((d, i) => [d, h.closes[i]] as const).filter(([d]) => d >= cutoff);
    if (keep.length < 5) continue;
    returns.set(
      asset.key,
      returnsByDate(
        keep.map(([d]) => d),
        keep.map(([, c]) => c),
      ),
    );
  }

  const baseReturns = returns.get(base.key);
  if (!baseReturns) throw new Error(`No history for ${baseKey}`);

  const rows = [];
  for (const asset of coreAssets()) {
    if (asset.key === base.key) continue;
    const other = returns.get(asset.key);
    if (!other) continue;

    const a: number[] = [];
    const b: number[] = [];
    for (const [date, value] of baseReturns) {
      const match = other.get(date);
      if (match == null) continue;
      a.push(value);
      b.push(match);
    }
    if (a.length < 10) continue;

    rows.push({
      key: asset.key,
      label: asset.label,
      klass: asset.klass,
      correlation: Math.round(pearson(a, b) * 100),
      samples: a.length,
    });
  }

  if (rows.length === 0) throw new Error("No overlapping history");
  rows.sort((a, b) => b.correlation - a.correlation);

  return { base: base.key, baseLabel: base.label, windowDays: days, rows };
}

export const correlationRouter = createRouter({
  assets: publicQuery.query(() => ({
    assets: coreAssets().map((a) => ({ key: a.key, label: a.label, klass: a.klass })),
  })),

  matrix: publicQuery.input(Input).query(async ({ input }) => {
    const r = await cached(cacheKey("correlation", input), 30 * MIN, () =>
      computeCorrelation(input.base, input.range),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
