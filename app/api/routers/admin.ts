import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, publicMutation, publicQuery } from "../middleware";
import { createUser, listUserRows } from "../lib/accountStore";
import { adminConfigured, adminKeyMatches, accountsDurable } from "../lib/env";

function assertAdmin(key: string | null | undefined) {
  if (!adminConfigured()) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "ADMIN_KEY is not set on the server. Put it in app/.env and restart, or add it in Vercel → Environment Variables.",
    });
  }
  if (!adminKeyMatches(key)) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Invalid admin key.",
    });
  }
}

export const adminRouter = createRouter({
  unlock: publicMutation
    .input(z.object({ key: z.string().optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      assertAdmin(input?.key ?? ctx.adminKey);
      return { ok: true as const, durable: accountsDurable() };
    }),

  users: publicQuery.query(async ({ ctx }) => {
    assertAdmin(ctx.adminKey);
    return listUserRows();
  }),

  createUser: publicMutation.mutation(async ({ ctx }) => {
    assertAdmin(ctx.adminKey);
    const user = await createUser();
    return { id: user.id, createdAt: user.createdAt };
  }),
});
