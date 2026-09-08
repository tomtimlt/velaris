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
