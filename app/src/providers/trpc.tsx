import { createTRPCReact } from "@trpc/react-query";
import { httpBatchLink } from "@trpc/client";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import superjson from "superjson";
import type { AppRouter } from "../../api/router";
import type { ReactNode } from "react";
import { readAdminKey } from "@/lib/admin";
import { readBetaSession } from "@/lib/beta";

export const trpc = createTRPCReact<AppRouter>();

/**
 * React Query pauses a retry — leaving the query stuck at `fetchStatus:
 * "paused"`, `status: "pending"` forever, neither loading nor errored —
 * whenever either of two conditions holds at the moment a retry is about to
 * fire:
 *   1. `networkMode: "online"` (the default) and `navigator.onLine` reads
 *      false, which real browsers do emit around a VPN reconnect;
 *   2. the document isn't focused, which is true for any background tab.
 *
 * A market terminal has no offline mode and is routinely left open in a
 * background tab, so both guards are counter-productive here: every query
 * should just keep trying the network directly regardless of tab focus.
 */
focusManager.setFocused(true);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: "always",
    },
  },
});
const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      transformer: superjson,
      fetch(input, init) {
        const headers = new Headers(init?.headers)
        const userId = readBetaSession()
        if (userId) headers.set("x-user-id", userId)
        const adminKey = readAdminKey()
        if (adminKey) headers.set("x-admin-key", adminKey)
        return globalThis.fetch(input, {
          ...(init ?? {}),
          headers,
          credentials: "include",
        });
      },
    }),
  ],
});

export function TRPCProvider({ children }: { children: ReactNode }) {
  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    </trpc.Provider>
  );
}
