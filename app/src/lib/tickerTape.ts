/**
 * TradingView ticker-tape symbols for the instruments this terminal actually
 * tracks. Keys match `api/lib/assets.ts` so the tape cannot drift from the
 * catalogue without a failing test.
 */
export const TICKER_TAPE: { key: string; symbol: string }[] = [
  { key: "SPX", symbol: "FOREXCOM:SPXUSD" },
  { key: "NDX", symbol: "FOREXCOM:NSXUSD" },
  { key: "DJI", symbol: "FOREXCOM:DJI" },
  { key: "DAX", symbol: "FOREXCOM:GER40" },
  { key: "FTSE", symbol: "FOREXCOM:UK100" },
  { key: "CAC", symbol: "FOREXCOM:FRA40" },
  { key: "EURUSD", symbol: "FX:EURUSD" },
  { key: "GBPUSD", symbol: "FX:GBPUSD" },
  { key: "USDJPY", symbol: "FX:USDJPY" },
  { key: "USDCHF", symbol: "FX:USDCHF" },
  { key: "AUDUSD", symbol: "FX:AUDUSD" },
  { key: "USDCAD", symbol: "FX:USDCAD" },
  { key: "GOLD", symbol: "CMCMARKETS:GOLD" },
  { key: "SILVER", symbol: "TVC:SILVER" },
  { key: "WTI", symbol: "TVC:USOIL" },
  { key: "BTC", symbol: "BITSTAMP:BTCUSD" },
  { key: "ETH", symbol: "BITSTAMP:ETHUSD" },
  { key: "SOL", symbol: "COINBASE:SOLUSD" },
];

export const TICKER_TAPE_SYMBOLS = TICKER_TAPE.map(item => item.symbol).join(",");
