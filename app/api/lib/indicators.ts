/**
 * Technical indicators over OHLCV bars.
 *
 * Private computation engine for the backtest strategies only — the chart
 * page renders indicators client-side via Highcharts' own indicators-all
 * module (src/components/chart/useChartEngine.ts), so this never grew into
 * a public catalogue: it computes exactly the 7 ids a strategy asks for.
 *
 * Warm-up slots are `null`, never `0` — a zero would dive the plot to the
 * origin and look like a crash.
 */

export type IndicatorId = "sma" | "ema" | "bbands" | "donchian" | "rsi" | "macd" | "atr";

export type ParamSpec = {
  key: string;
  kind: "int" | "float";
  default: number;
  min?: number;
  max?: number;
};

type IndicatorDescriptor = {
  id: IndicatorId;
  params: ParamSpec[];
  outputKeys: string[];
  /** atr/donchian need real highs/lows — meaningless on synthesised OHLC. */
  needsHl?: boolean;
};

export type IndicatorBars = {
  opens: number[];
  highs: number[];
  lows: number[];
  closes: number[];
  volumes: number[];
  dates?: string[];
};

export type IndicatorCaps = {
  candles?: boolean;
};

export type IndicatorRequest = {
  id: string;
  params?: Record<string, number>;
};

export type IndicatorSeries = {
  id: IndicatorId;
  outputs: { key: string; values: (number | null)[] }[];
};

const P = {
  period: (d = 14, max = 400): ParamSpec => ({ key: "period", kind: "int", default: d, min: 1, max }),
  mult: (d = 2, max = 10): ParamSpec => ({ key: "mult", kind: "float", default: d, min: 0.1, max }),
};

const INDICATORS: IndicatorDescriptor[] = [
  { id: "sma", params: [P.period(20)], outputKeys: ["sma"] },
  { id: "ema", params: [P.period(20)], outputKeys: ["ema"] },
  { id: "bbands", params: [P.period(20), P.mult(2)], outputKeys: ["mid", "upper", "lower"] },
  { id: "donchian", params: [P.period(20)], outputKeys: ["mid", "upper", "lower"], needsHl: true },
  { id: "rsi", params: [P.period(14)], outputKeys: ["rsi"] },
  {
    id: "macd",
    params: [
      { key: "fast", kind: "int", default: 12, min: 1, max: 200 },
      { key: "slow", kind: "int", default: 26, min: 2, max: 400 },
      { key: "signal", kind: "int", default: 9, min: 1, max: 100 },
    ],
    outputKeys: ["macd", "signal", "hist"],
  },
  { id: "atr", params: [P.period(14)], outputKeys: ["atr"], needsHl: true },
];

const BY_ID = new Map(INDICATORS.map((d) => [d.id, d]));

function nulls(n: number): (number | null)[] {
  return new Array<number | null>(n).fill(null);
}

function param(specs: ParamSpec[], params: Record<string, number> | undefined, key: string): number {
  const spec = specs.find((s) => s.key === key);
  const fallback = spec?.default ?? 0;
  const raw = params?.[key];
  if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
  let v = spec?.kind === "int" ? Math.round(raw) : raw;
  if (spec?.min != null) v = Math.max(spec.min, v);
  if (spec?.max != null) v = Math.min(spec.max, v);
  return v;
}

// ---------- Shared kernels ----------

/** Simple moving average. First `period - 1` slots are null. */
export function sma(xs: number[], period: number): (number | null)[] {
  const out = nulls(xs.length);
  if (period < 1) return out;
  let sum = 0;
  for (let i = 0; i < xs.length; i++) {
    sum += xs[i];
    if (i >= period) sum -= xs[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/** EMA seeded on the SMA of the first `period` samples. */
export function ema(xs: number[], period: number): (number | null)[] {
  const out = nulls(xs.length);
  if (period < 1 || xs.length < period) return out;
  const k = 2 / (period + 1);
  let acc = 0;
  for (let i = 0; i < period; i++) acc += xs[i];
  let prev = acc / period;
  out[period - 1] = prev;
  for (let i = period; i < xs.length; i++) {
    prev = (xs[i] - prev) * k + prev;
    out[i] = prev;
  }
  return out;
}

/** Wilder smoothing — the base of RSI and ATR. Seeded like EMA on SMA. */
export function rma(xs: number[], period: number): (number | null)[] {
  const out = nulls(xs.length);
  if (period < 1 || xs.length < period) return out;
  let acc = 0;
  for (let i = 0; i < period; i++) acc += xs[i];
  let prev = acc / period;
  out[period - 1] = prev;
  for (let i = period; i < xs.length; i++) {
    prev = (prev * (period - 1) + xs[i]) / period;
    out[i] = prev;
  }
  return out;
}

/** Population standard deviation over a rolling window. */
export function rollingStdev(xs: number[], period: number): (number | null)[] {
  const out = nulls(xs.length);
  if (period < 1) return out;
  for (let i = period - 1; i < xs.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) sum += xs[i - period + 1 + j];
    const mean = sum / period;
    let acc = 0;
    for (let j = 0; j < period; j++) {
      const d = xs[i - period + 1 + j] - mean;
      acc += d * d;
    }
    out[i] = Math.sqrt(acc / period);
  }
  return out;
}

export function trueRange(highs: number[], lows: number[], closes: number[]): number[] {
  const out = new Array<number>(highs.length);
  for (let i = 0; i < highs.length; i++) {
    if (i === 0) {
      out[i] = Math.max(0, highs[i] - lows[i]);
      continue;
    }
    out[i] = Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i - 1]),
      Math.abs(lows[i] - closes[i - 1]),
    );
  }
  return out;
}

export function highest(xs: number[], period: number): (number | null)[] {
  const out = nulls(xs.length);
  if (period < 1) return out;
  for (let i = period - 1; i < xs.length; i++) {
    let m = -Infinity;
    for (let j = 0; j < period; j++) {
      const v = xs[i - period + 1 + j];
      if (v > m) m = v;
    }
    out[i] = m;
  }
  return out;
}

export function lowest(xs: number[], period: number): (number | null)[] {
  const out = nulls(xs.length);
  if (period < 1) return out;
  for (let i = period - 1; i < xs.length; i++) {
    let m = Infinity;
    for (let j = 0; j < period; j++) {
      const v = xs[i - period + 1 + j];
      if (v < m) m = v;
    }
    out[i] = m;
  }
  return out;
}

/** EMA over a series that already has leading nulls (MACD signal). */
function emaNullable(xs: (number | null)[], period: number): (number | null)[] {
  const compact: number[] = [];
  const at: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i];
    if (v != null) {
      compact.push(v);
      at.push(i);
    }
  }
  const e = ema(compact, period);
  const out = nulls(xs.length);
  for (let j = 0; j < e.length; j++) out[at[j]] = e[j];
  return out;
}

function zipSub(a: (number | null)[], b: (number | null)[]): (number | null)[] {
  const n = Math.min(a.length, b.length);
  const out = nulls(n);
  for (let i = 0; i < n; i++) {
    const x = a[i];
    const y = b[i];
    if (x != null && y != null) out[i] = x - y;
  }
  return out;
}

function zipAddMul(
  mid: (number | null)[],
  width: (number | null)[],
  k: number,
): (number | null)[] {
  const n = Math.min(mid.length, width.length);
  const out = nulls(n);
  for (let i = 0; i < n; i++) {
    const m = mid[i];
    const w = width[i];
    if (m != null && w != null) out[i] = m + k * w;
  }
  return out;
}

// ---------- Studies ----------

function rsi(closes: number[], period: number): (number | null)[] {
  const out = nulls(closes.length);
  if (closes.length < period + 1) return out;
  const gains: number[] = [];
  const losses: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gains.push(d > 0 ? d : 0);
    losses.push(d < 0 ? -d : 0);
  }
  const ag = rma(gains, period);
  const al = rma(losses, period);
  for (let i = 0; i < ag.length; i++) {
    const g = ag[i];
    const l = al[i];
    if (g == null || l == null) continue;
    if (l === 0) out[i + 1] = g === 0 ? 50 : 100;
    else if (g === 0) out[i + 1] = 0;
    else out[i + 1] = 100 - 100 / (1 + g / l);
  }
  return out;
}

function macd(
  closes: number[],
  fast: number,
  slow: number,
  signal: number,
): { macd: (number | null)[]; signal: (number | null)[]; hist: (number | null)[] } {
  const a = ema(closes, Math.min(fast, slow));
  const b = ema(closes, Math.max(fast, slow));
  const line = zipSub(a, b);
  const sig = emaNullable(line, signal);
  return { macd: line, signal: sig, hist: zipSub(line, sig) };
}

function atr(highs: number[], lows: number[], closes: number[], period: number): (number | null)[] {
  return rma(trueRange(highs, lows, closes), period);
}

function allowed(d: IndicatorDescriptor, caps?: IndicatorCaps): boolean {
  if (!caps) return true;
  if (d.needsHl && caps.candles === false) return false;
  return true;
}

function series(d: IndicatorDescriptor, outputs: Record<string, (number | null)[]>): IndicatorSeries {
  return {
    id: d.id,
    outputs: d.outputKeys.map((key) => ({ key, values: outputs[key] ?? [] })),
  };
}

function computeOne(d: IndicatorDescriptor, bars: IndicatorBars, params?: Record<string, number>): IndicatorSeries {
  const { highs, lows, closes } = bars;
  const p = (key: string) => param(d.params, params, key);

  switch (d.id) {
    case "sma":
      return series(d, { sma: sma(closes, p("period")) });
    case "ema":
      return series(d, { ema: ema(closes, p("period")) });
    case "bbands": {
      const period = p("period");
      const mult = p("mult");
      const mid = sma(closes, period);
      const sd = rollingStdev(closes, period);
      return series(d, { mid, upper: zipAddMul(mid, sd, mult), lower: zipAddMul(mid, sd, -mult) });
    }
    case "donchian": {
      const period = p("period");
      const upper = highest(highs, period);
      const lower = lowest(lows, period);
      const mid = nulls(closes.length);
      for (let i = 0; i < closes.length; i++) {
        const u = upper[i];
        const l = lower[i];
        if (u != null && l != null) mid[i] = (u + l) / 2;
      }
      return series(d, { mid, upper, lower });
    }
    case "rsi":
      return series(d, { rsi: rsi(closes, p("period")) });
    case "macd":
      return series(d, macd(closes, p("fast"), p("slow"), p("signal")));
    case "atr":
      return series(d, { atr: atr(highs, lows, closes, p("period")) });
  }
}

/**
 * Compute the requested studies. A spec this payload cannot support (an
 * unknown/removed id, or needsHl on synthesised OHLC) is dropped rather
 * than faked.
 */
export function computeIndicators(
  bars: IndicatorBars,
  specs: IndicatorRequest[],
  caps?: IndicatorCaps,
): IndicatorSeries[] {
  const out: IndicatorSeries[] = [];
  for (const spec of specs) {
    const d = BY_ID.get(spec.id as IndicatorId);
    if (!d || !allowed(d, caps)) continue;
    out.push(computeOne(d, bars, spec.params));
  }
  return out;
}
