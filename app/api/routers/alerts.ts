/**
 * Price alerts — CRUD plus the trigger history the poller writes.
 *
 * Unlike every other router here, this one owns mutable state rather than
 * proxying a data source, so nothing is cached: a list that lags a create by
 * a minute would read as the create having failed.
 */
import { z } from "zod";
import { createRouter, publicMutation, publicQuery } from "../middleware";
import { assetByKey, RAW_SYMBOL_RE } from "../lib/assets";
import type { Alert } from "../lib/alerts";
import {
  addAlert,
  listAlerts,
  listTriggers,
  markTriggersRead,
  patchAlert,
  removeAlert,
} from "../lib/alertStore";
import {
  addUserAlert,
  listUserAlerts,
  listUserTriggers,
  markUserTriggersRead,
  patchUserAlert,
  removeUserAlert,
} from "../lib/accountStore";
import { scoped } from "../lib/scope";
import { startAlertPoller } from "../lib/alertRunner";

// Reaching a router at all means the server is up and should be watching.
startAlertPoller();

const CreateInput = z.object({
  assetKey: z.string().regex(RAW_SYMBOL_RE),
  kind: z.enum(["price", "percent"]),
  direction: z.enum(["above", "below"]),
  threshold: z.number().positive(),
  // Capped at the five days of intraday bars the poller can actually see.
  windowHours: z.number().int().min(1).max(120).default(24),
  note: z.string().max(140).default(""),
  repeat: z.boolean().default(false),
});

export const alertsRouter = createRouter({
  list: publicQuery.query(async ({ ctx }) => {
    const userId = scoped(ctx);
    const alerts = userId ? await listUserAlerts(userId) : await listAlerts();
    return alerts.map(a => ({
      ...a,
      assetLabel: assetByKey(a.assetKey)?.label ?? a.assetKey,
    }));
  }),

  triggers: publicQuery.query(async ({ ctx }) => {
    const userId = scoped(ctx);
    // Newest first: the page shows the most recent fires at the top. The
    // shared store already returns them that way; the per-account list
    // doesn't, so it's reversed here to match.
    const triggers = userId
      ? [...(await listUserTriggers(userId))].reverse()
      : await listTriggers();
    return {
      triggers,
      unread: triggers.filter(t => !t.read).length,
    };
  }),

  create: publicMutation.input(CreateInput).mutation(async ({ ctx, input }) => {
    const userId = scoped(ctx);
    const alert: Alert = {
      ...input,
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      active: true,
      createdAt: new Date().toISOString(),
      lastTriggeredAt: null,
      // Seeded by the first poll, which is what makes a crossing detectable
      // instead of firing on a condition that was already true.
      lastPrice: null,
    };
    return userId ? await addUserAlert(userId, alert) : await addAlert(alert);
  }),

  setActive: publicMutation
    .input(z.object({ id: z.string(), active: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const userId = scoped(ctx);
      // Re-arming clears the stale reference price so the crossing test
      // restarts from wherever the market is now.
      const patch = input.active
        ? { active: true, lastPrice: null }
        : { active: false };
      return userId
        ? await patchUserAlert(userId, input.id, patch)
        : await patchAlert(input.id, patch);
    }),

  remove: publicMutation
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = scoped(ctx);
      const removed = userId
        ? await removeUserAlert(userId, input.id)
        : await removeAlert(input.id);
      return { removed };
    }),

  markRead: publicMutation
    .input(z.object({ ids: z.array(z.string()).optional() }))
    .mutation(async ({ ctx, input }) => {
      const userId = scoped(ctx);
      if (userId) await markUserTriggersRead(userId, input.ids);
      else await markTriggersRead(input.ids);
      return { ok: true };
    }),
});
