/**
 * Deterministic regime marker: rolling-vol percentile × Kaufman efficiency.
 * Not a hidden Markov model — a labelled overlay for the stat lab.
 */
import { percentileOf } from "../microstructure";
import { rollingStdev } from "./rolling";

export type RegimeLabel = "quiet" | "trend" | "chop" | "shock";

export type RegimePoint = {
  vol: number;
  volPct: number;
  efficiency: number;
  label: RegimeLabel;
};

function efficiency(window: number[]): number {
  let sum = 0;
  let abs = 0;
  for (const r of window) {
    sum += r;
    abs += Math.abs(r);
  }
  return abs === 0 ? 0 : Math.abs(sum) / abs;
}

function labelOf(volPct: number, er: number): RegimeLabel {
  if (volPct >= 80 && er < 0.25) return "shock";
  if (er >= 0.45) return "trend";
  if (volPct < 20) return "quiet";
  return "chop";
}

export function regimes(returns: number[], window = 21): (RegimePoint | null)[] {
  const vols = rollingStdev(returns, window);
  const known: number[] = [];
  for (const v of vols) if (v != null) known.push(v);
  const sorted = known.slice().sort((a, b) => a - b);
  const out: (RegimePoint | null)[] = returns.map(() => null);
  for (let i = window - 1; i < returns.length; i++) {
    const vol = vols[i];
    if (vol == null) continue;
    const slice = returns.slice(i - window + 1, i + 1);
    const er = efficiency(slice);
    const volPct = percentileOf(sorted, vol);
    out[i] = { vol, volPct, efficiency: er, label: labelOf(volPct, er) };
  }
  return out;
}
