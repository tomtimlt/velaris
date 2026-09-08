/**
 * Technical indicators over OHLCV bars.
 *
 * Warm-up slots are `null`, never `0` — a zero would dive the plot to the
 * origin and look like a crash. Callers that cannot supply highs/lows or
 * volume (synthesised FX, Yahoo spot FX) drop those studies via `caps`.
 */

export type PanelKind = "overlay" | "pane";
export type OutputKind = "line" | "band" | "histogram" | "cloud";

export type ParamSpec = {
  key: string;
  label: string;
  kind: "int" | "float";
  default: number;
  min?: number;
  max?: number;
  step?: number;
};

export type OutputSpec = {
  key: string;
  label: string;
  kind: OutputKind;
};

export const INDICATOR_IDS = [
  "sma",
  "ema",
  "wma",
  "bbands",
  "keltner",
  "donchian",
  "supertrend",
  "ichimoku",
  "vwap",
  "rsi",
  "macd",
  "stoch",
  "cci",
  "willr",
  "roc",
  "mom",
  "stdev",
  "atr",
  "adx",
  "obv",
] as const;

export type IndicatorId = (typeof INDICATOR_IDS)[number];

export type IndicatorDescriptor = {
  id: IndicatorId;
  name: string;
  panel: PanelKind;
  params: ParamSpec[];
  outputs: OutputSpec[];
  domain?: [number, number];
  levels?: number[];
  needsHl?: boolean;
  needsVolume?: boolean;
  /** VWAP is a session-anchored cumulative — meaningless on daily bars. */
  intradayOnly?: boolean;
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
  volume?: boolean;
  intraday?: boolean;
};

export type IndicatorRequest = {
  id: string;
  params?: Record<string, number>;
};

export type IndicatorSeries = {
  id: IndicatorId;
  name: string;
  panel: PanelKind;
  outputs: { key: string; label: string; kind: OutputKind; values: (number | null)[] }[];
  domain?: [number, number];
  levels?: number[];
};

const P = {
  period: (d = 14, max = 400): ParamSpec => ({
    key: "period",
    label: "Period",
    kind: "int",
    default: d,
    min: 1,
    max,
  }),
  mult: (d = 2, max = 10): ParamSpec => ({
    key: "mult",
    label: "Mult",
    kind: "float",
    default: d,
    min: 0.1,
    max,
    step: 0.1,
  }),
};

export const INDICATORS: IndicatorDescriptor[] = [
  { id: "sma", name: "SMA", panel: "overlay", params: [P.period(20)], outputs: [{ key: "sma", label: "SMA", kind: "line" }] },
  { id: "ema", name: "EMA", panel: "overlay", params: [P.period(20)], outputs: [{ key: "ema", label: "EMA", kind: "line" }] },
  { id: "wma", name: "WMA", panel: "overlay", params: [P.period(20)], outputs: [{ key: "wma", label: "WMA", kind: "line" }] },
  {
    id: "bbands",
    name: "Bollinger",
    panel: "overlay",
    params: [P.period(20), P.mult(2)],
    outputs: [
      { key: "mid", label: "Mid", kind: "line" },
      { key: "upper", label: "Upper", kind: "band" },
      { key: "lower", label: "Lower", kind: "band" },
    ],
  },
  {
    id: "keltner",
    name: "Keltner",
    panel: "overlay",
    params: [P.period(20), P.mult(2)],
    needsHl: true,
    outputs: [
      { key: "mid", label: "Mid", kind: "line" },
      { key: "upper", label: "Upper", kind: "band" },
      { key: "lower", label: "Lower", kind: "band" },
    ],
  },
  {
    id: "donchian",
    name: "Donchian",
    panel: "overlay",
    params: [P.period(20)],
    needsHl: true,
    outputs: [
      { key: "mid", label: "Mid", kind: "line" },
      { key: "upper", label: "Upper", kind: "band" },
      { key: "lower", label: "Lower", kind: "band" },
    ],
  },
  {
    id: "supertrend",
    name: "SuperTrend",
    panel: "overlay",
    params: [P.period(10), P.mult(3)],
    needsHl: true,
    outputs: [
      { key: "st", label: "ST", kind: "line" },
      { key: "dir", label: "Dir", kind: "line" },
    ],
  },
  {
    id: "ichimoku",
    name: "Ichimoku",
    panel: "overlay",
    params: [
      { key: "tenkan", label: "Tenkan", kind: "int", default: 9, min: 1, max: 100 },
      { key: "kijun", label: "Kijun", kind: "int", default: 26, min: 1, max: 200 },
      { key: "senkou", label: "Senkou B", kind: "int", default: 52, min: 1, max: 400 },
      { key: "displacement", label: "Offset", kind: "int", default: 26, min: 1, max: 200 },
    ],
    needsHl: true,
    outputs: [
      { key: "tenkan", label: "Tenkan", kind: "line" },
      { key: "kijun", label: "Kijun", kind: "line" },
      { key: "spanA", label: "Span A", kind: "cloud" },
      { key: "spanB", label: "Span B", kind: "cloud" },
      { key: "chikou", label: "Chikou", kind: "line" },
    ],
  },
  {
    id: "vwap",
    name: "VWAP",
    panel: "overlay",
    params: [],
    needsVolume: true,
    needsHl: true,
    intradayOnly: true,
    outputs: [{ key: "vwap", label: "VWAP", kind: "line" }],
  },
  {
    id: "rsi",
    name: "RSI",
    panel: "pane",
    params: [P.period(14)],
    domain: [0, 100],
    levels: [30, 70],
    outputs: [{ key: "rsi", label: "RSI", kind: "line" }],
  },
  {
    id: "macd",
    name: "MACD",
    panel: "pane",
    params: [
      { key: "fast", label: "Fast", kind: "int", default: 12, min: 1, max: 200 },
      { key: "slow", label: "Slow", kind: "int", default: 26, min: 2, max: 400 },
      { key: "signal", label: "Signal", kind: "int", default: 9, min: 1, max: 100 },
    ],
    levels: [0],
    outputs: [
      { key: "macd", label: "MACD", kind: "line" },
      { key: "signal", label: "Signal", kind: "line" },
      { key: "hist", label: "Hist", kind: "histogram" },
    ],
  },
  {
    id: "stoch",
    name: "Stochastic",
    panel: "pane",
    params: [
      P.period(14),
      { key: "smooth", label: "Smooth", kind: "int", default: 3, min: 1, max: 50 },
    ],
    domain: [0, 100],
    levels: [20, 80],
    needsHl: true,
    outputs: [
      { key: "k", label: "%K", kind: "line" },
      { key: "d", label: "%D", kind: "line" },
    ],
  },
  {
    id: "cci",
    name: "CCI",
    panel: "pane",
    params: [P.period(20)],
    levels: [-100, 100],
    needsHl: true,
    outputs: [{ key: "cci", label: "CCI", kind: "line" }],
  },
  {
    id: "willr",
    name: "Williams %R",
    panel: "pane",
    params: [P.period(14)],
    domain: [-100, 0],
    levels: [-80, -20],
    needsHl: true,
    outputs: [{ key: "willr", label: "%R", kind: "line" }],
  },
  {
    id: "roc",
    name: "ROC",
    panel: "pane",
    params: [P.period(12)],
    levels: [0],
    outputs: [{ key: "roc", label: "ROC", kind: "line" }],
  },
  {
    id: "mom",
    name: "Momentum",
    panel: "pane",
    params: [P.period(10)],
    levels: [0],
    outputs: [{ key: "mom", label: "Mom", kind: "line" }],
  },
  {
    id: "stdev",
    name: "Std Dev",
    panel: "pane",
    params: [P.period(20)],
    outputs: [{ key: "stdev", label: "StdDev", kind: "line" }],
  },
  {
    id: "atr",
    name: "ATR",
    panel: "pane",
    params: [P.period(14)],
    needsHl: true,
    outputs: [{ key: "atr", label: "ATR", kind: "line" }],
  },
  {
    id: "adx",
    name: "ADX",
    panel: "pane",
    params: [P.period(14)],
    domain: [0, 100],
    levels: [25],
    needsHl: true,
    outputs: [
      { key: "adx", label: "ADX", kind: "line" },
      { key: "plusDi", label: "+DI", kind: "line" },
      { key: "minusDi", label: "-DI", kind: "line" },
    ],
  },
  {
    id: "obv",
    name: "OBV",
    panel: "pane",
    params: [],
    needsVolume: true,
    outputs: [{ key: "obv", label: "OBV", kind: "line" }],
  },
];

const BY_ID = new Map(INDICATORS.map((d) => [d.id, d]));

export function indicatorById(id: string): IndicatorDescriptor | undefined {
  return BY_ID.get(id as IndicatorId);
}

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

/** Linearly weighted moving average, heaviest on the most recent bar. */
export function wma(xs: number[], period: number): (number | null)[] {
  const out = nulls(xs.length);
  if (period < 1) return out;
  const denom = (period * (period + 1)) / 2;
  for (let i = period - 1; i < xs.length; i++) {
    let s = 0;
    for (let j = 0; j < period; j++) s += xs[i - period + 1 + j] * (j + 1);
    out[i] = s / denom;
  }
  return out;
}

/** Wilder smoothing — the base of RSI, ATR and ADX. Seeded like EMA on SMA. */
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

function smaNullable(xs: (number | null)[], period: number): (number | null)[] {
  const compact: number[] = [];
  const at: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i];
    if (v != null) {
      compact.push(v);
      at.push(i);
    }
  }
  const s = sma(compact, period);
  const out = nulls(xs.length);
  for (let j = 0; j < s.length; j++) out[at[j]] = s[j];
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

function typical(highs: number[], lows: number[], closes: number[]): number[] {
  return closes.map((c, i) => (highs[i] + lows[i] + c) / 3);
}

function sessionKey(date: string): string {
  return date.includes("T") ? date.slice(0, 10) : date;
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

function stochastic(
  highs: number[],
  lows: number[],
  closes: number[],
  period: number,
  smooth: number,
): { k: (number | null)[]; d: (number | null)[] } {
  const hh = highest(highs, period);
  const ll = lowest(lows, period);
  const k = nulls(closes.length);
  for (let i = 0; i < closes.length; i++) {
    const h = hh[i];
    const l = ll[i];
    if (h == null || l == null) continue;
    const span = h - l;
    k[i] = span === 0 ? 50 : ((closes[i] - l) / span) * 100;
  }
  return { k, d: smaNullable(k, smooth) };
}

function cci(highs: number[], lows: number[], closes: number[], period: number): (number | null)[] {
  const tp = typical(highs, lows, closes);
  const mid = sma(tp, period);
  const out = nulls(closes.length);
  for (let i = period - 1; i < closes.length; i++) {
    const m = mid[i];
    if (m == null) continue;
    let dev = 0;
    for (let j = 0; j < period; j++) dev += Math.abs(tp[i - period + 1 + j] - m);
    const md = dev / period;
    out[i] = md === 0 ? 0 : (tp[i] - m) / (0.015 * md);
  }
  return out;
}

function willr(highs: number[], lows: number[], closes: number[], period: number): (number | null)[] {
  const hh = highest(highs, period);
  const ll = lowest(lows, period);
  const out = nulls(closes.length);
  for (let i = 0; i < closes.length; i++) {
    const h = hh[i];
    const l = ll[i];
    if (h == null || l == null) continue;
    const span = h - l;
    out[i] = span === 0 ? -50 : ((h - closes[i]) / span) * -100;
  }
  return out;
}

function roc(closes: number[], period: number): (number | null)[] {
  const out = nulls(closes.length);
  for (let i = period; i < closes.length; i++) {
    const prev = closes[i - period];
    if (prev === 0) continue;
    out[i] = (closes[i] / prev - 1) * 100;
  }
  return out;
}

function momentum(closes: number[], period: number): (number | null)[] {
  const out = nulls(closes.length);
  for (let i = period; i < closes.length; i++) out[i] = closes[i] - closes[i - period];
  return out;
}

function atr(highs: number[], lows: number[], closes: number[], period: number): (number | null)[] {
  return rma(trueRange(highs, lows, closes), period);
}

function adx(highs: number[], lows: number[], closes: number[], period: number): {
  adx: (number | null)[];
  plusDi: (number | null)[];
  minusDi: (number | null)[];
} {
  const n = closes.length;
  const plusDm: number[] = new Array(n).fill(0);
  const minusDm: number[] = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const up = highs[i] - highs[i - 1];
    const down = lows[i - 1] - lows[i];
    plusDm[i] = up > down && up > 0 ? up : 0;
    minusDm[i] = down > up && down > 0 ? down : 0;
  }
  const trs = trueRange(highs, lows, closes);
  const smTr = rma(trs, period);
  const smPlus = rma(plusDm, period);
  const smMinus = rma(minusDm, period);
  const plusDi = nulls(n);
  const minusDi = nulls(n);
  const dx = nulls(n);
  for (let i = 0; i < n; i++) {
    const tr = smTr[i];
    const p = smPlus[i];
    const m = smMinus[i];
    if (tr == null || p == null || m == null || tr === 0) continue;
    const pdi = (100 * p) / tr;
    const mdi = (100 * m) / tr;
    plusDi[i] = pdi;
    minusDi[i] = mdi;
    const den = pdi + mdi;
    dx[i] = den === 0 ? 0 : (100 * Math.abs(pdi - mdi)) / den;
  }
  const compact: number[] = [];
  const at: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = dx[i];
    if (v != null) {
      compact.push(v);
      at.push(i);
    }
  }
  const smDx = rma(compact, period);
  const adxLine = nulls(n);
  for (let j = 0; j < smDx.length; j++) adxLine[at[j]] = smDx[j];
  return { adx: adxLine, plusDi, minusDi };
}

function obv(closes: number[], volumes: number[]): (number | null)[] {
  const out = nulls(closes.length);
  if (closes.length === 0) return out;
  // Bar 0 has no prior close; the running total starts after the first print.
  let acc = 0;
  out[0] = null;
  for (let i = 1; i < closes.length; i++) {
    if (closes[i] > closes[i - 1]) acc += volumes[i];
    else if (closes[i] < closes[i - 1]) acc -= volumes[i];
    out[i] = acc;
  }
  return out;
}

function vwap(
  highs: number[],
  lows: number[],
  closes: number[],
  volumes: number[],
  dates: string[],
): (number | null)[] {
  const out = nulls(closes.length);
  let session = "";
  let pv = 0;
  let vol = 0;
  for (let i = 0; i < closes.length; i++) {
    const key = dates[i] ? sessionKey(dates[i]) : "";
    if (key !== session) {
      session = key;
      pv = 0;
      vol = 0;
    }
    const tp = (highs[i] + lows[i] + closes[i]) / 3;
    pv += tp * volumes[i];
    vol += volumes[i];
    out[i] = vol === 0 ? null : pv / vol;
  }
  return out;
}

function supertrend(
  highs: number[],
  lows: number[],
  closes: number[],
  period: number,
  factor: number,
): { st: (number | null)[]; dir: (number | null)[] } {
  const atrArr = atr(highs, lows, closes, period);
  const n = closes.length;
  const st = nulls(n);
  const dir = nulls(n);
  let up = 0;
  let dn = 0;
  let trend = 1;
  for (let i = 0; i < n; i++) {
    const a = atrArr[i];
    if (a == null) continue;
    const mid = (highs[i] + lows[i]) / 2;
    let basicUp = mid - factor * a;
    let basicDn = mid + factor * a;
    if (i > 0 && st[i - 1] != null) {
      basicUp = closes[i - 1] > up ? Math.max(basicUp, up) : basicUp;
      basicDn = closes[i - 1] < dn ? Math.min(basicDn, dn) : basicDn;
      if (trend === 1 && closes[i] < basicUp) trend = -1;
      else if (trend === -1 && closes[i] > basicDn) trend = 1;
    }
    up = basicUp;
    dn = basicDn;
    dir[i] = trend;
    st[i] = trend === 1 ? up : dn;
  }
  return { st, dir };
}

function midpoint(highs: number[], lows: number[], period: number): (number | null)[] {
  const hh = highest(highs, period);
  const ll = lowest(lows, period);
  const out = nulls(highs.length);
  for (let i = 0; i < highs.length; i++) {
    const h = hh[i];
    const l = ll[i];
    if (h != null && l != null) out[i] = (h + l) / 2;
  }
  return out;
}

function shiftForward(xs: (number | null)[], offset: number): (number | null)[] {
  const out = nulls(xs.length);
  for (let i = 0; i < xs.length; i++) {
    const src = i - offset;
    if (src >= 0) out[i] = xs[src];
  }
  return out;
}

function ichimoku(
  highs: number[],
  lows: number[],
  closes: number[],
  tenkanP: number,
  kijunP: number,
  senkouP: number,
  displacement: number,
) {
  const tenkan = midpoint(highs, lows, tenkanP);
  const kijun = midpoint(highs, lows, kijunP);
  const spanBraw = midpoint(highs, lows, senkouP);
  const spanAraw = nulls(closes.length);
  for (let i = 0; i < closes.length; i++) {
    const t = tenkan[i];
    const k = kijun[i];
    if (t != null && k != null) spanAraw[i] = (t + k) / 2;
  }
  const chikou = nulls(closes.length);
  for (let i = 0; i < closes.length; i++) {
    const src = i + displacement;
    if (src < closes.length) chikou[i] = closes[src];
  }
  return {
    tenkan,
    kijun,
    spanA: shiftForward(spanAraw, displacement),
    spanB: shiftForward(spanBraw, displacement),
    chikou,
  };
}

function allowed(d: IndicatorDescriptor, caps?: IndicatorCaps): boolean {
  if (!caps) return true;
  if (d.needsHl && caps.candles === false) return false;
  if (d.needsVolume && caps.volume === false) return false;
  if (d.intradayOnly && caps.intraday === false) return false;
  return true;
}

function series(
  d: IndicatorDescriptor,
  outputs: Record<string, (number | null)[]>,
): IndicatorSeries {
  return {
    id: d.id,
    name: d.name,
    panel: d.panel,
    domain: d.domain,
    levels: d.levels,
    outputs: d.outputs.map((o) => ({
      key: o.key,
      label: o.label,
      kind: o.kind,
      values: outputs[o.key] ?? [],
    })),
  };
}

function computeOne(d: IndicatorDescriptor, bars: IndicatorBars, params?: Record<string, number>): IndicatorSeries {
  const { highs, lows, closes, volumes, dates } = bars;
  const p = (key: string) => param(d.params, params, key);

  switch (d.id) {
    case "sma":
      return series(d, { sma: sma(closes, p("period")) });
    case "ema":
      return series(d, { ema: ema(closes, p("period")) });
    case "wma":
      return series(d, { wma: wma(closes, p("period")) });
    case "bbands": {
      const period = p("period");
      const mult = p("mult");
      const mid = sma(closes, period);
      const sd = rollingStdev(closes, period);
      return series(d, { mid, upper: zipAddMul(mid, sd, mult), lower: zipAddMul(mid, sd, -mult) });
    }
    case "keltner": {
      const period = p("period");
      const mult = p("mult");
      const mid = ema(closes, period);
      const width = atr(highs, lows, closes, period);
      return series(d, { mid, upper: zipAddMul(mid, width, mult), lower: zipAddMul(mid, width, -mult) });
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
    case "supertrend":
      return series(d, supertrend(highs, lows, closes, p("period"), p("mult")));
    case "ichimoku":
      return series(d, ichimoku(highs, lows, closes, p("tenkan"), p("kijun"), p("senkou"), p("displacement")));
    case "vwap":
      return series(d, { vwap: vwap(highs, lows, closes, volumes, dates ?? []) });
    case "rsi":
      return series(d, { rsi: rsi(closes, p("period")) });
    case "macd":
      return series(d, macd(closes, p("fast"), p("slow"), p("signal")));
    case "stoch":
      return series(d, stochastic(highs, lows, closes, p("period"), p("smooth")));
    case "cci":
      return series(d, { cci: cci(highs, lows, closes, p("period")) });
    case "willr":
      return series(d, { willr: willr(highs, lows, closes, p("period")) });
    case "roc":
      return series(d, { roc: roc(closes, p("period")) });
    case "mom":
      return series(d, { mom: momentum(closes, p("period")) });
    case "stdev":
      return series(d, { stdev: rollingStdev(closes, p("period")) });
    case "atr":
      return series(d, { atr: atr(highs, lows, closes, p("period")) });
    case "adx":
      return series(d, adx(highs, lows, closes, p("period")));
    case "obv":
      return series(d, { obv: obv(closes, volumes) });
  }
}

/**
 * Compute the requested studies. Specs that the payload cannot support
 * (no volume, synthesised OHLC, daily VWAP) are dropped rather than faked.
 */
export function computeIndicators(
  bars: IndicatorBars,
  specs: IndicatorRequest[],
  caps?: IndicatorCaps,
): IndicatorSeries[] {
  const out: IndicatorSeries[] = [];
  for (const spec of specs) {
    const d = indicatorById(spec.id);
    if (!d || !allowed(d, caps)) continue;
    out.push(computeOne(d, bars, spec.params));
  }
  return out;
}
