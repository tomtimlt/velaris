/** Shared shapes for the backtest engine. */

export type Side = -1 | 0 | 1;

export const STRATEGY_IDS = [
  "smaCross",
  "emaCross",
  "macdTrend",
  "donchianBreakout",
  "atrChannelBreakout",
  "rsiReversion",
  "bollingerReversion",
  "buyHold",
] as const;

export type StrategyId = (typeof STRATEGY_IDS)[number];

export type StrategyMeta = {
  id: StrategyId;
  name: string;
  params: {
    key: string;
    label: string;
    default: number;
    min: number;
    max: number;
    step?: number;
  }[];
  needsHl?: boolean;
};

export type OhlcBars = {
  dates: string[];
  opens: number[];
  highs: number[];
  lows: number[];
  closes: number[];
  volumes: number[];
  candles: boolean;
};

export type Trade = {
  entryBar: number;
  exitBar: number;
  entryDate: string;
  exitDate: string;
  side: 1 | -1;
  entry: number;
  exit: number;
  ret: number;
  reason: "signal" | "stop" | "target";
};

export type Metrics = {
  totalReturn: number;
  cagr: number;
  volatility: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  maxDrawdown: number;
  maxDrawdownBars: number;
  winRate: number;
  profitFactor: number;
  expectancy: number;
  payoff: number;
  exposure: number;
  trades: number;
  barsPerYear: number;
};

export type BacktestResult = {
  trades: Trade[];
  equity: number[];
  buyHold: number[];
  drawdown: number[];
  dates: string[];
  executedOnClose: boolean;
  metrics: Metrics;
};

export type EngineOpts = {
  /** Cost in basis points of notional, charged on |Δposition|. */
  costBps?: number;
  /** ATR multiple; 0 disables. Stop is tested before target in the same bar. */
  stopAtr?: number;
  targetAtr?: number;
  atrPeriod?: number;
};

export type SavedRun = {
  id: string;
  savedAt: number;
  asset: string;
  range: string;
  strategy: StrategyId;
  params: Record<string, number>;
  costBps: number;
  stopAtr: number;
  targetAtr: number;
  metrics: Metrics;
};
