/**
 * Saved view presets: each one names a set of hidden sidebar items.
 * No auth, no sessions — a single-machine terminal just stores layouts,
 * and the active preset id lives in the browser's localStorage.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, publicMutation, publicQuery } from "../middleware";
import { createPreset, deletePreset, listPresets, updatePreset } from "../lib/presetStore";

const NameInput = z.object({
  name: z.string().trim().min(1).max(40),
});

const HiddenInput = z.object({
  id: z.string(),
  hiddenPaths: z.array(z.string()),
});

export const presetsRouter = createRouter({
  list: publicQuery.query(async () => listPresets()),

  create: publicMutation
    .input(NameInput.extend({ hiddenPaths: z.array(z.string()).default([]) }))
    .mutation(async ({ input }) => createPreset(input.name, input.hiddenPaths)),

  rename: publicMutation
    .input(z.object({ id: z.string(), name: z.string().trim().min(1).max(40) }))
    .mutation(async ({ input }) => {
      const updated = await updatePreset(input.id, { name: input.name });
      if (!updated) throw new TRPCError({ code: "NOT_FOUND" });
      return updated;
    }),

  setHidden: publicMutation.input(HiddenInput).mutation(async ({ input }) => {
    const updated = await updatePreset(input.id, { hiddenPaths: input.hiddenPaths });
    if (!updated) throw new TRPCError({ code: "NOT_FOUND" });
    return updated;
  }),

  remove: publicMutation.input(z.object({ id: z.string() })).mutation(async ({ input }) => {
    try {
      return { removed: await deletePreset(input.id) };
    } catch {
      throw new TRPCError({ code: "BAD_REQUEST", message: "At least one preset must remain." });
    }
  }),
});
