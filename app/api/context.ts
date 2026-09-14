import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import { getUser, type UserAccount } from "./lib/accountStore";

export type TrpcContext = {
  req: Request;
  resHeaders: Headers;
  userId: string | null;
  adminKey: string | null;
  user: UserAccount | null;
};

export async function createContext(
  opts: FetchCreateContextFnOptions,
): Promise<TrpcContext> {
  const userId = opts.req.headers.get("x-user-id");
  const adminKey = opts.req.headers.get("x-admin-key");
  const user = userId ? ((await getUser(userId)) ?? null) : null;
  return {
    req: opts.req,
    resHeaders: opts.resHeaders,
    userId: user ? user.id : null,
    adminKey,
    user,
  };
}