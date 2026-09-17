/**
 * Background poller that decides when alerts fire.
 *
 * Evaluating on the server rather than in the page is the whole point of the
 * feature: an alert that only works while a tab is open is a widget, not an
 * alert. This way "EUR/USD crossed 1.05 at 03:12" is waiting in the history
 * when the terminal is next opened.
 */
import { resolveSymbol } from "./assets";
import { fetchHistories } from "./history";
import type { History } from "./providers";
import {
  describe,
  shouldFire,
  type Alert,
  type PriceSnapshot,
  type Trigger,
} from "./alerts";
import { commitPoll, listAlerts } from "./alertStore";
import { commitUserPoll, listAllUserAlerts } from "./accountStore";

const POLL_MS = 60_000;

/**
 * Intraday bars reach back five days, which is what caps `windowHours` at
 * 120 in the router's input schema — the two limits are the same limit.
 */
const RANGE = "5d";
const RANGE_DAYS = 5;

/**
 * Latest close plus the close nearest `windowHours` ago.
 *
 * Returns null for a series with no usable bars: a source that failed this
 * minute should leave every alert on it untouched, not compare against a
 * stale or invented price.
 */
export function snapshotFrom(
  h: History | null,
  windowHours: number
): PriceSnapshot | null {
  if (!h || h.closes.length === 0) return null;

  const current = h.closes[h.closes.length - 1];
  if (!Number.isFinite(current)) return null;

  const cutoff = Date.now() - windowHours * 3600_000;
  // Walk back to the first bar at or before the cutoff; falling off the front
  // means the window predates the data, so the oldest bar is the best anchor.
  let idx = 0;
  for (let i = h.dates.length - 1; i >= 0; i--) {
    if (Date.parse(h.dates[i]) <= cutoff) {
      idx = i;
      break;
    }
  }
  const reference = h.closes[idx];
  if (!Number.isFinite(reference)) return null;

  return { current, reference };
}

function triggerFor(alert: Alert, price: number, now: Date): Trigger {
  const asset = resolveSymbol(alert.assetKey);
  return {
    id: `${alert.id}-${now.getTime()}`,
    alertId: alert.id,
    assetKey: alert.assetKey,
    label: describe(alert, asset.label),
    price,
    firedAt: now.toISOString(),
    read: false,
  };
}

type Verdict = {
  updates: { id: string; patch: Partial<Alert> }[];
  triggers: Trigger[];
};

/**
 * Judges one batch of active alerts against fresh prices. No storage: the
 * caller decides where the verdicts land, which is what lets the same
 * evaluation run once for the shared local list and once per account.
 */
async function evaluateBatch(alerts: Alert[], now: Date): Promise<Verdict> {
  const active = alerts.filter(a => a.active);
  if (active.length === 0) return { updates: [], triggers: [] };

  const keys = [...new Set(active.map(a => a.assetKey))];
  const histories = await fetchHistories(keys, RANGE, RANGE_DAYS, true);

  const updates: Verdict["updates"] = [];
  const triggers: Trigger[] = [];

  for (const alert of active) {
    const snap = snapshotFrom(
      histories[alert.assetKey] ?? null,
      alert.windowHours
    );
    if (!snap) continue;

    const fires = shouldFire(alert, snap, now.getTime());
    const patch: Partial<Alert> = { lastPrice: snap.current };

    if (fires) {
      triggers.push(triggerFor(alert, snap.current, now));
      patch.lastTriggeredAt = now.toISOString();
      // A one-shot alert has done its job; a repeating one stays armed.
      if (!alert.repeat) patch.active = false;
    }

    updates.push({ id: alert.id, patch });
  }

  return { updates, triggers };
}

/**
 * One evaluation pass over every active alert — the shared local list plus
 * every account's own — each committed back to wherever it came from.
 * Returns how many fired in total.
 */
export async function pollOnce(): Promise<number> {
  const now = new Date();
  let fired = 0;

  const shared = await evaluateBatch(await listAlerts(), now);
  await commitPoll(shared.updates, shared.triggers);
  fired += shared.triggers.length;

  for (const { userId, alerts } of await listAllUserAlerts()) {
    const verdict = await evaluateBatch(alerts, now);
    if (verdict.updates.length > 0 || verdict.triggers.length > 0) {
      await commitUserPoll(userId, verdict.updates, verdict.triggers);
    }
    fired += verdict.triggers.length;
  }

  return fired;
}

/**
 * Starts the interval once per process.
 *
 * The dev server re-imports this module on reload, so the guard lives on
 * globalThis rather than in module scope — otherwise every edit would leave
 * another poller running behind it.
 */
const FLAG = Symbol.for("macro.alertPoller");
type Global = typeof globalThis & { [FLAG]?: boolean };

export function startAlertPoller(): void {
  const g = globalThis as Global;
  if (g[FLAG]) return;
  g[FLAG] = true;

  const tick = () => {
    // A poll that throws must not kill the interval: a source being down for
    // a minute should cost one cycle, not every future one.
    pollOnce().catch(err => {
      console.error(
        "[alerts] poll failed:",
        err instanceof Error ? err.message : err
      );
    });
  };

  setInterval(tick, POLL_MS).unref?.();
  tick();
}
