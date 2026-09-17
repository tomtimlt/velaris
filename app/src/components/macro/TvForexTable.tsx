import { useEffect, useState } from "react";
import Panel from "./Panel";

const SCRIPT_SRC =
  "https://widgets.tradingview-widget.com/w/en/tv-forex-table.js";

let loading: Promise<void> | null = null;

function waitForScript(script: HTMLScriptElement): Promise<void> {
  if (script.getAttribute("data-tv-ready")) return Promise.resolve();
  return new Promise((resolve, reject) => {
    script.addEventListener(
      "load",
      () => {
        script.setAttribute("data-tv-ready", "1");
        resolve();
      },
      { once: true }
    );
    script.addEventListener(
      "error",
      () => reject(new Error("TradingView forex table failed to load")),
      { once: true }
    );
  });
}

/** Load the TradingView module once; the custom element upgrades in place. */
export function ensureTvForexTableScript(): Promise<void> {
  if (
    typeof customElements !== "undefined" &&
    customElements.get("tv-forex-table")
  ) {
    return Promise.resolve();
  }
  if (loading) return loading;
  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${SCRIPT_SRC}"]`
  );
  loading = (
    existing
      ? waitForScript(existing)
      : new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.type = "module";
          script.src = SCRIPT_SRC;
          script.onload = () => {
            script.setAttribute("data-tv-ready", "1");
            resolve();
          };
          script.onerror = () =>
            reject(new Error("TradingView forex table failed to load"));
          document.head.appendChild(script);
        })
  ).catch(err => {
    loading = null;
    throw err;
  });
  return loading;
}

function useHtmlTheme(): "light" | "dark" {
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light"
  );
  useEffect(() => {
    const root = document.documentElement;
    const sync = () =>
      setTheme(root.classList.contains("dark") ? "dark" : "light");
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  return theme;
}

/**
 * TradingView `tv-forex-table` web component — daily % change cross rates.
 */
export default function TvForexTable({ className }: { className?: string }) {
  const theme = useHtmlTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureTvForexTableScript().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Panel
      title="Forex Cross Rates"
      className={className}
      bodyClassName="overflow-x-auto p-0"
      error={failed}
      onRetry={() => {
        setFailed(false);
        void ensureTvForexTableScript().catch(() => setFailed(true));
      }}
    >
      <div className="tv-forex-host min-h-[420px] flex-1">
        <tv-forex-table
          displayed-value="dailyChange"
          theme={theme}
          style={{ display: "block", width: "100%", height: "100%" }}
        />
      </div>
    </Panel>
  );
}
