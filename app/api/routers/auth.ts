import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, publicMutation } from "../middleware";
import { heartbeatUser, isUuid, loginUser } from "../lib/accountStore";

export const authRouter = createRouter({
  login: publicMutation
    .input(z.object({ uuid: z.string().trim().min(1).max(64) }))
    .mutation(async ({ input }) => {
      if (!isUuid(input.uuid)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid access key." });
      }
      const user = await loginUser(input.uuid);
      if (!user) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Unknown access key." });
      }
      return { id: user.id };
    }),

  heartbeat: publicMutation.mutation(async ({ ctx }) => {
    if (!ctx.userId) throw new TRPCError({ code: "UNAUTHORIZED" });
    const ok = await heartbeatUser(ctx.userId);
    if (!ok) throw new TRPCError({ code: "UNAUTHORIZED" });
    return { ok: true };
  }),
});
