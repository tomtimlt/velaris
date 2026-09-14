/**
 * Saved view presets: each one names a set of hidden sidebar items.
 * Signed-in testers read/write the presets on their UUID account;
 * a local unauthenticated terminal still uses the shared JSON file.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, publicMutation, publicQuery } from "../middleware";
import {
  createUserPreset,
  deleteUserPreset,
  listUserPresets,
  updateUserPreset,
} from "../lib/accountStore";
import { uuidAuthRequired } from "../lib/env";
import { createPreset, deletePreset, listPresets, updatePreset } from "../lib/presetStore";

const NameInput = z.object({
  name: z.string().trim().min(1).max(40),
});

const HiddenInput = z.object({
  id: z.string(),
  hiddenPaths: z.array(z.string()),
});

function scoped(ctx: { userId: string | null }): string | null {
  if (ctx.userId) return ctx.userId;
  if (uuidAuthRequired()) throw new TRPCError({ code: "UNAUTHORIZED" });
  return null;
}

export const presetsRouter = createRouter({
  list: publicQuery.query(async ({ ctx }) => {
    const userId = scoped(ctx);
    return userId ? listUserPresets(userId) : listPresets();
  }),

  create: publicMutation
    .input(NameInput.extend({ hiddenPaths: z.array(z.string()).default([]) }))
    .mutation(async ({ ctx, input }) => {
      const userId = scoped(ctx);
      if (!userId) return createPreset(input.name, input.hiddenPaths);
      const created = await createUserPreset(userId, input.name, input.hiddenPaths);
      if (!created) throw new TRPCError({ code: "UNAUTHORIZED" });
      return created;
    }),

  rename: publicMutation
    .input(z.object({ id: z.string(), name: z.string().trim().min(1).max(40) }))
    .mutation(async ({ ctx, input }) => {
      const userId = scoped(ctx);
      const updated = userId
        ? await updateUserPreset(userId, input.id, { name: input.name })
        : await updatePreset(input.id, { name: input.name });
      if (!updated) throw new TRPCError({ code: "NOT_FOUND" });
      return updated;
    }),

  setHidden: publicMutation.input(HiddenInput).mutation(async ({ ctx, input }) => {
    const userId = scoped(ctx);
    const updated = userId
      ? await updateUserPreset(userId, input.id, { hiddenPaths: input.hiddenPaths })
      : await updatePreset(input.id, { hiddenPaths: input.hiddenPaths });
    if (!updated) throw new TRPCError({ code: "NOT_FOUND" });
    return updated;
  }),

  remove: publicMutation.input(z.object({ id: z.string() })).mutation(async ({ ctx, input }) => {
    try {
      const userId = scoped(ctx);
      const removed = userId ? await deleteUserPreset(userId, input.id) : await deletePreset(input.id);
      return { removed };
    } catch {
      throw new TRPCError({ code: "BAD_REQUEST", message: "At least one preset must remain." });
    }
  }),
});