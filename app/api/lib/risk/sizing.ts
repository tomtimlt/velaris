/**
 * Position sizing. Default Kelly is quarter-Kelly.
 */

export function fixedFraction(equity: number, riskPct: number, stopDist: number): number {
  if (stopDist <= 0 || equity <= 0) return 0;
  return (equity * riskPct) / stopDist;
}

/**
 * f* = p − (1−p)/b, then scaled by `fraction` (0.25 = quarter-Kelly).
 * Clipped to [0, 1].
 */
export function kelly(winRate: number, payoff: number, fraction = 0.25): number {
  if (payoff <= 0) return 0;
  const f = winRate - (1 - winRate) / payoff;
  return Math.max(0, Math.min(1, f * fraction));
}

export function atrSize(
  equity: number,
  riskPct: number,
  atr: number,
  atrMult: number,
  price: number,
): number {
  const stop = atr * atrMult;
  if (stop <= 0 || price <= 0) return 0;
  const units = fixedFraction(equity, riskPct, stop);
  return units;
}

/** Pip size for a compact FX symbol (EURUSD) or metal. */
export function pipSizeOf(pair: string): number {
  const p = pair.replace("/", "").toUpperCase();
  if (p.includes("JPY") || p === "XAGUSD" || p === "SILVER") return 0.01;
  if (p === "XAUUSD" || p === "GOLD") return 0.1;
  if (p === "XNGUSD" || p === "NATGAS") return 0.001;
  return 0.0001;
}

export const STANDARD_LOT = 100_000;

/**
 * Value of one pip for `units` of `pair`, expressed in the quote currency.
 * For EURUSD that is USD; for USDJPY it is JPY.
 */
export function pipValueQuote(pair: string, price: number, units: number): number {
  if (price <= 0 || units <= 0) return 0;
  return pipSizeOf(pair) * units;
}

/**
 * Convert a quote-currency pip value into the account currency.
 *
 * `quoteToAccount` is the price of 1 quote unit in account currency
 * (USDJPY with a USD account → 1 / USDJPY).
 */
export function pipValueAccount(
  pair: string,
  price: number,
  units: number,
  quoteToAccount: number,
): number {
  return pipValueQuote(pair, price, units) * quoteToAccount;
}

export function quoteToAccountRate(
  pair: string,
  account: string,
  price: number,
  crosses: Record<string, number> = {},
): number {
  const compact = pair.replace("/", "").toUpperCase();
  const base = compact.slice(0, 3);
  const quote = compact.slice(3, 6);
  const acc = account.replace("/", "").toUpperCase();
  if (!quote || !acc) return 1;
  if (quote === acc) return 1;
  if (base === acc && price > 0) return 1 / price;
  const direct = crosses[`${quote}${acc}`];
  if (direct && direct > 0) return direct;
  const inv = crosses[`${acc}${quote}`];
  if (inv && inv > 0) return 1 / inv;
  return 1;
}

export type PositionSize = {
  units: number;
  lots: number;
  miniLots: number;
  microLots: number;
  moneyRisk: number;
  pipValue: number;
};

/**
 * MyFXBook-style position size: risk a fixed fraction of equity against a
 * stop measured in pips.
 */
export function positionSize(input: {
  equity: number;
  riskPct: number;
  stopPips: number;
  price: number;
  pair: string;
  quoteToAccount?: number;
}): PositionSize {
  const quoteToAccount = input.quoteToAccount ?? 1;
  const moneyRisk = input.equity * input.riskPct;
  const pipPerUnit = pipValueAccount(input.pair, input.price, 1, quoteToAccount);
  const denom = input.stopPips * pipPerUnit;
  const units = moneyRisk > 0 && denom > 0 ? moneyRisk / denom : 0;
  const lots = units / STANDARD_LOT;
  return {
    units,
    lots,
    miniLots: lots * 10,
    microLots: lots * 100,
    moneyRisk,
    pipValue: pipValueAccount(input.pair, input.price, STANDARD_LOT, quoteToAccount),
  };
}
