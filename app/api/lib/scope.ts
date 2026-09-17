/**
 * Resolves the account a router's reads/writes are scoped to.
 *
 * Signed-in testers get their own UUID account; a local unauthenticated
 * terminal falls back to the shared, single-tenant store — except when this
 * process is the hosted beta, where anonymous access is refused outright.
 */
import { TRPCError } from "@trpc/server";
import { uuidAuthRequired } from "./env";

export function scoped(ctx: { userId: string | null }): string | null {
  if (ctx.userId) return ctx.userId;
  if (uuidAuthRequired()) throw new TRPCError({ code: "UNAUTHORIZED" });
  return null;
}
