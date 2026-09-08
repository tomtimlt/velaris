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
  list: publicQuery.query(async () => {
    const alerts = await listAlerts();
    return alerts.map((a) => ({
      ...a,
      assetLabel: assetByKey(a.assetKey)?.label ?? a.assetKey,
    }));
  }),

  triggers: publicQuery.query(async () => {
    const triggers = await listTriggers();
    return {
      triggers,
      unread: triggers.filter((t) => !t.read).length,
    };
  }),

  create: publicMutation.input(CreateInput).mutation(async ({ input }) => {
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
    return addAlert(alert);
  }),

  setActive: publicMutation
    .input(z.object({ id: z.string(), active: z.boolean() }))
    .mutation(async ({ input }) => {
      // Re-arming clears the stale reference price so the crossing test
      // restarts from wherever the market is now.
      const patch = input.active
        ? { active: true, lastPrice: null }
        : { active: false };
      return patchAlert(input.id, patch);
    }),

  remove: publicMutation
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input }) => ({ removed: await removeAlert(input.id) })),

  markRead: publicMutation
    .input(z.object({ ids: z.array(z.string()).optional() }))
    .mutation(async ({ input }) => {
      await markTriggersRead(input.ids);
      return { ok: true };
    }),
});
