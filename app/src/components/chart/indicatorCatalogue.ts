/**
 * Highcharts Stock built-in indicator catalogue.
 *
 * These ids match the series types registered by the indicators-all module.
 * The `pane` flag tells the UI whether the study gets its own axis.
 */
export type IndicatorParam = {
  key: string;
  label: string;
  type: "number" | "select";
  default: number | string;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
};

export type IndicatorCategory =
  | "Moving averages"
  | "Oscillators"
  | "Volatility"
  | "Volume"
  | "Trend"
  | "Regression"
  | "Other";

export type IndicatorDef = {
  type: string;
  label: string;
  short: string;
  category: IndicatorCategory;
  pane: boolean;
  params: IndicatorParam[];
  needsVolume?: boolean;
};

const period = (d = 14): IndicatorParam => ({
  key: "params.period",
  label: "Period",
  type: "number",
  default: d,
  min: 1,
  max: 400,
  step: 1,
});

const fastSlowSignal = (): IndicatorParam[] => [
  { key: "params.fastPeriod", label: "Fast", type: "number", default: 12, min: 1, max: 200 },
  { key: "params.slowPeriod", label: "Slow", type: "number", default: 26, min: 1, max: 400 },
  { key: "params.signalPeriod", label: "Signal", type: "number", default: 9, min: 1, max: 100 },
];

export const INDICATOR_DEFS: IndicatorDef[] = [
  // Moving averages (overlay)
  { type: "sma", label: "Simple Moving Average", short: "SMA", category: "Moving averages", pane: false, params: [period(20)] },
  { type: "ema", label: "Exponential Moving Average", short: "EMA", category: "Moving averages", pane: false, params: [period(20)] },
  { type: "wma", label: "Weighted Moving Average", short: "WMA", category: "Moving averages", pane: false, params: [period(20)] },
  { type: "dema", label: "Double EMA", short: "DEMA", category: "Moving averages", pane: false, params: [period(20)] },
  { type: "tema", label: "Triple EMA", short: "TEMA", category: "Moving averages", pane: false, params: [period(20)] },

  // Volatility / bands (overlay)
  {
    type: "bb",
    label: "Bollinger Bands",
    short: "BB",
    category: "Volatility",
    pane: false,
    params: [
      period(20),
      { key: "params.standardDeviation", label: "StdDev", type: "number", default: 2, min: 0.1, max: 10, step: 0.1 },
    ],
  },
  {
    type: "abands",
    label: "Acceleration Bands",
    short: "ABANDS",
    category: "Volatility",
    pane: false,
    params: [period(20), { key: "params.factor", label: "Factor", type: "number", default: 0.001, min: 0, max: 1, step: 0.001 }],
  },
  {
    type: "keltnerchannels",
    label: "Keltner Channels",
    short: "KC",
    category: "Volatility",
    pane: false,
    params: [
      period(20),
      { key: "params.multiplier", label: "Multiplier", type: "number", default: 2, min: 0.1, max: 10, step: 0.1 },
    ],
  },
  {
    type: "priceenvelopes",
    label: "Price Envelopes",
    short: "Env",
    category: "Volatility",
    pane: false,
    params: [period(20), { key: "params.topBand", label: "Top %", type: "number", default: 2.5, min: 0.1, max: 50, step: 0.1 }],
  },
  { type: "psar", label: "Parabolic SAR", short: "SAR", category: "Trend", pane: false, params: [] },
  { type: "supertrend", label: "SuperTrend", short: "ST", category: "Trend", pane: false, params: [] },
  { type: "zigzag", label: "Zig Zag", short: "ZigZag", category: "Trend", pane: false, params: [] },

  // Regression
  { type: "linearregression", label: "Linear Regression", short: "LR", category: "Regression", pane: false, params: [period(20)] },
  {
    type: "linearregressionangle",
    label: "Linear Regression Angle",
    short: "LRA",
    category: "Regression",
    pane: true,
    params: [period(20)],
  },
  {
    type: "linearregressionintercept",
    label: "Linear Regression Intercept",
    short: "LRI",
    category: "Regression",
    pane: true,
    params: [period(20)],
  },
  {
    type: "linearregressionslope",
    label: "Linear Regression Slope",
    short: "LRS",
    category: "Regression",
    pane: true,
    params: [period(20)],
  },

  // Ichimoku / pivot / other overlays
  { type: "ikh", label: "Ichimoku Kinko Hyo", short: "Ichimoku", category: "Trend", pane: false, params: [] },
  { type: "pivotpoints", label: "Pivot Points", short: "Pivot", category: "Other", pane: false, params: [] },
  { type: "pc", label: "Price Channel", short: "PC", category: "Volatility", pane: false, params: [period(20)] },
  { type: "vwap", label: "Volume Weighted Average Price", short: "VWAP", category: "Volume", pane: false, params: [], needsVolume: true },
  { type: "vbp", label: "Volume by Price", short: "VBP", category: "Volume", pane: false, params: [], needsVolume: true },

  // Oscillators (pane)
  { type: "rsi", label: "Relative Strength Index", short: "RSI", category: "Oscillators", pane: true, params: [period(14)] },
  {
    type: "macd",
    label: "MACD",
    short: "MACD",
    category: "Oscillators",
    pane: true,
    params: fastSlowSignal(),
  },
  { type: "stochastic", label: "Stochastic", short: "Stoch", category: "Oscillators", pane: true, params: [] },
  { type: "slowstochastic", label: "Slow Stochastic", short: "Slow Stoch", category: "Oscillators", pane: true, params: [] },
  { type: "cci", label: "Commodity Channel Index", short: "CCI", category: "Oscillators", pane: true, params: [period(20)] },
  { type: "williamsr", label: "Williams %R", short: "%R", category: "Oscillators", pane: true, params: [period(14)] },
  { type: "aroon", label: "Aroon", short: "Aroon", category: "Oscillators", pane: true, params: [period(14)] },
  { type: "aroonoscillator", label: "Aroon Oscillator", short: "Aroon Osc", category: "Oscillators", pane: true, params: [period(14)] },
  { type: "ao", label: "Awesome Oscillator", short: "AO", category: "Oscillators", pane: true, params: [] },
  { type: "apo", label: "Absolute Price Oscillator", short: "APO", category: "Oscillators", pane: true, params: fastSlowSignal() },
  { type: "ppo", label: "Percentage Price Oscillator", short: "PPO", category: "Oscillators", pane: true, params: fastSlowSignal() },
  { type: "momentum", label: "Momentum", short: "Mom", category: "Oscillators", pane: true, params: [period(10)] },
  { type: "roc", label: "Rate of Change", short: "ROC", category: "Oscillators", pane: true, params: [period(12)] },
  { type: "trix", label: "TRIX", short: "TRIX", category: "Oscillators", pane: true, params: [period(15)] },
  { type: "cmo", label: "Chande Momentum Oscillator", short: "CMO", category: "Oscillators", pane: true, params: [period(14)] },
  { type: "disparityindex", label: "Disparity Index", short: "DI", category: "Oscillators", pane: true, params: [period(14)] },

  // Trend / volatility pane
  { type: "atr", label: "Average True Range", short: "ATR", category: "Volatility", pane: true, params: [period(14)] },
  { type: "natr", label: "Normalized ATR", short: "NATR", category: "Volatility", pane: true, params: [period(14)] },
  { type: "adx", label: "Average Directional Index", short: "ADX", category: "Trend", pane: true, params: [period(14)] },
  { type: "dmi", label: "Directional Movement Index", short: "DMI", category: "Trend", pane: true, params: [period(14)] },
  { type: "dpo", label: "Detrended Price Oscillator", short: "DPO", category: "Oscillators", pane: true, params: [period(14)] },

  // Volume pane
  { type: "obv", label: "On Balance Volume", short: "OBV", category: "Volume", pane: true, params: [], needsVolume: true },
  { type: "cmf", label: "Chaikin Money Flow", short: "CMF", category: "Volume", pane: true, params: [period(20)], needsVolume: true },
  { type: "chaikin", label: "Chaikin Oscillator", short: "Chaikin", category: "Volume", pane: true, params: [], needsVolume: true },
  { type: "klinger", label: "Klinger Oscillator", short: "Klinger", category: "Volume", pane: true, params: [], needsVolume: true },
  { type: "mfi", label: "Money Flow Index", short: "MFI", category: "Volume", pane: true, params: [period(14)], needsVolume: true },
];

export function indicatorByType(type: string): IndicatorDef | undefined {
  return INDICATOR_DEFS.find((d) => d.type === type);
}

export const VOLUME_INDICATORS = new Set(["ad", "cmf", "klinger", "mfi", "obv", "vbp", "vwap"]);
