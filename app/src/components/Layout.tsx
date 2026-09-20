import { Outlet, useLocation } from "react-router";
import CommandChrome from "@/components/CommandChrome";
import TvTickerTape from "@/components/TvTickerTape";
import CommandPalette from "@/components/CommandPalette";
import { cn } from "@/lib/utils";

/**
 * Application shell.
 * 100dvh, no page-level scroll on the shell itself: full-bleed command bar +
 * ticker, and the content area scrolls with its own content's height.
 *
 * /monitor fills the content pane (no padding, no inner scroll).
 * /economic-calendar fills the pane with padding so the table scrolls inside
 * the panel instead of the page scrolling past it.
 * /monitor and /macro-world keep the previous Bloomberg look via
 * `.theme-bloomberg` — the rest of the terminal follows Trading Terminal.
 */
export default function Layout() {
  const { pathname } = useLocation();
  const bleed = pathname === "/monitor" || pathname === "/chart";
  const fill = pathname === "/economic-calendar";
  const legacy = pathname === "/monitor" || pathname === "/macro-world";

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-bg-app">
      <div className="shrink-0 overflow-hidden border-b border-border ui-glass-soft">
        <CommandChrome />
        <TvTickerTape />
      </div>
      <main
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          bleed
            ? "overflow-hidden p-0"
            : fill
              ? "overflow-hidden p-3"
              : legacy
                ? "overflow-y-auto p-4"
                : "overflow-y-auto p-3",
          legacy && "theme-bloomberg"
        )}
      >
        <Outlet />
      </main>
      <CommandPalette />
    </div>
  );
}
