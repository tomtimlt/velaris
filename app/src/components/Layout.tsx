import { Outlet, useLocation } from "react-router";
import CommandChrome from "@/components/CommandChrome";
import TvTickerTape from "@/components/TvTickerTape";
import CommandPalette from "@/components/CommandPalette";
import ErrorBoundary from "@/components/ErrorBoundary";
import { cn } from "@/lib/utils";

/**
 * Application shell.
 * 100dvh, no page-level scroll on the shell itself: full-bleed command bar +
 * ticker tape, and the content area scrolls with its own content's height.
 *
 * /monitor fills the content pane (no padding, no inner scroll).
 * /monitor and /macro-world keep the previous Bloomberg look via
 * `.theme-bloomberg` — the rest of the terminal follows Trading Terminal.
 */
export default function Layout() {
  const { pathname } = useLocation();
  const bleed = pathname === "/monitor" || pathname === "/chart";
  const legacy = pathname === "/monitor" || pathname === "/macro-world";

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-bg-app">
      <CommandChrome />
      <TvTickerTape />
      <main
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          bleed
            ? "overflow-hidden p-0"
            : legacy
              ? "overflow-y-auto p-4"
              : "overflow-y-auto p-3",
          legacy && "theme-bloomberg"
        )}
      >
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <CommandPalette />
    </div>
  );
}
