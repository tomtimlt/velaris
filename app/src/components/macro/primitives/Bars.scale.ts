/** Height of a SplitColumns bar on a fixed 0–100 axis. */
export function columnFillPct(value: number): number {
  return Math.max(0, Math.min(100, value))
}

/** Mid-scale reference for SplitColumns — always half the plot, even at 0/0. */
export const SPLIT_MARKER_PCT = 50
