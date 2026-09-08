/**
 * Alert model and the pure rules that decide when one fires.
 *
 * The evaluation functions here take prices and return verdicts — no I/O, no
 * clock, no storage — so the interesting behaviour (crossing vs standing
 * condition, cooldowns) is unit-testable without a running poller.
 */

export type AlertKind = "price" | "percent";
export type Direction = "above" | "below";

export type Alert = {
  id: string;
  /** Key from the shared ASSETS catalogue (api/lib/assets.ts). */
  assetKey: string;
  kind: AlertKind;
  direction: Direction;
  /** Price level for "price" alerts; percent magnitude for "percent". */
  threshold: number;
  /** Lookback window for "percent" alerts, in hours. Ignored for "price". */
  windowHours: number;
  note: string;
  /** Re-arms after firing instead of switching itself off. */
  repeat: boolean;
  active: boolean;
  createdAt: string;
  lastTriggeredAt: string | null;
  /** Price at the previous poll — the other half of a crossing test. */
  lastPrice: number | null;
};

export type Trigger = {
  id: string;
  alertId: string;
  assetKey: string;
  /** Rendered at fire time so history survives the alert being edited. */
  label: string;
  price: number;
  firedAt: string;
  read: boolean;
};

/**
 * True when the price moved from one side of `level` to the other.
 *
 * A standing condition is not a crossing. An alert set for "EURUSD above
 * 1.05" while the pair already trades at 1.08 must not fire on its first
 * poll: the trader asked to hear about the crossing, so the level has to be
 * approached from the other side before it counts. Seeding `lastPrice` at
 * creation is what makes that first comparison meaningful.
 */
export function crossed(
  prev: number,
  curr: number,
  direction: Direction,
  level: number,
): boolean {
  if (direction === "above") return prev <= level && curr > level;
  return prev >= level && curr < level;
}

/** Signed percent change between two prices. */
export function pctChange(from: number, to: number): number {
  if (from === 0) return 0;
  return ((to - from) / Math.abs(from)) * 100;
}

/**
 * True when a move over the lookback window clears the threshold in the
 * requested direction. `threshold` is a magnitude, so "below 2%" means a
 * fall of at least 2%, not a change of at least -2%.
 */
export function movedBy(
  from: number,
  to: number,
  direction: Direction,
  threshold: number,
): boolean {
  const change = pctChange(from, to);
  return direction === "above" ? change >= threshold : change <= -threshold;
}

/**
 * A percent alert describes a condition that stays true for as long as the
 * move stands, so firing it on every poll would bury the one notification
 * that mattered. It stays quiet for the length of its own window after
 * firing — the next alert is then about a genuinely new move.
 */
export function inCooldown(alert: Alert, now: number): boolean {
  if (!alert.lastTriggeredAt) return false;
  const since = now - Date.parse(alert.lastTriggeredAt);
  return since < alert.windowHours * 3600_000;
}

/** Human-readable summary, also used as the trigger's frozen label. */
export function describe(alert: Alert, assetLabel: string): string {
  if (alert.kind === "price") {
    return `${assetLabel} ${alert.direction} ${alert.threshold}`;
  }
  const sign = alert.direction === "above" ? "+" : "-";
  return `${assetLabel} ${sign}${alert.threshold}% in ${alert.windowHours}h`;
}

export type PriceSnapshot = {
  /** Latest close. */
  current: number;
  /** Close closest to `windowHours` ago, for percent alerts. */
  reference: number;
};

/**
 * Decides whether an alert fires against a fresh snapshot.
 *
 * Returns the price to record as the trigger's, or null to stay silent.
 * The caller owns persistence; this only judges.
 */
export function shouldFire(
  alert: Alert,
  snap: PriceSnapshot,
  now: number,
): boolean {
  if (!alert.active) return false;

  if (alert.kind === "price") {
    // No previous observation yet — this poll only arms the crossing test.
    if (alert.lastPrice == null) return false;
    return crossed(alert.lastPrice, snap.current, alert.direction, alert.threshold);
  }

  if (inCooldown(alert, now)) return false;
  return movedBy(snap.reference, snap.current, alert.direction, alert.threshold);
}
