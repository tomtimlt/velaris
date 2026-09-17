/**
 * Shared types for the multi-chart trading workspace.
 *
 * Highcharts-specific shapes (annotations, yAxis options) are kept as unknown
 * JSON so the rest of the app does not depend on the chart library's internals.
 */
import { sanitizeTimeframe, type Timeframe } from "@/lib/chartTimeframes";

export type ChartType =
  | "candlestick"
  | "hollowcandlestick"
  | "heikinashi"
  | "ohlc"
  | "hlc"
  | "line"
  | "area"
  | "column"
  | "baseline";

export type ScaleMode = "normal" | "log" | "percent" | "indexed100";

export type IndicatorInstance = {
  uid: string;
  type: string;
  params: Record<string, number | string>;
  visible: boolean;
  seriesId: string;
};

export type PosDir = "long" | "short";
export type Pos = { dir: PosDir; entry: number; stop: number; target: number };

export type ChartState = {
  symbol: string;
  label: string;
  timeframe: Timeframe;
  chartType: ChartType;
  scale: {
    mode: ScaleMode;
    invert: boolean;
    autoFit: boolean;
  };
  indicators: IndicatorInstance[];
  annotations: unknown[];
  position: Pos | null;
  showVolume: boolean;
  showSessions: boolean;
  timezone: string;
};

export type Bars = {
  dates: string[];
  opens: number[];
  highs: number[];
  lows: number[];
  closes: number[];
  volumes: number[];
  candles: boolean;
  volume: boolean;
  tz: string;
  priceHint: number | null;
  source: string;
  stale?: boolean;
  updatedAt?: number;
};

export type LayoutMode = "1" | "2v" | "2h" | "3" | "4";

export type WorkspaceLayout = {
  mode: LayoutMode;
  sync: { symbol: boolean; timeframe: boolean; crosshair: boolean };
  sizes: number[];
};

export const DEFAULT_LAYOUT: WorkspaceLayout = {
  mode: "1",
  sync: { symbol: false, timeframe: false, crosshair: false },
  sizes: [],
};

export function defaultChartState(): ChartState {
  return {
    symbol: "EURUSD",
    label: "EURUSD",
    timeframe: "1D",
    chartType: "candlestick",
    scale: { mode: "normal", invert: false, autoFit: true },
    indicators: [],
    annotations: [],
    position: null,
    showVolume: true,
    showSessions: false,
    timezone: "Europe/Paris",
  };
}

export function sanitizeChartState(s: ChartState): ChartState {
  return { ...s, timeframe: sanitizeTimeframe(s.timeframe) };
}
