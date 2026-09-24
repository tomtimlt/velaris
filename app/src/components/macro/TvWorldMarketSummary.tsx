import { useEffect, useState, type ReactNode } from "react";
import Panel from "./Panel";
import { useHtmlTheme } from "./tvWidget";

export const TV_WORLD_MARKET_SUMMARY_SRC =
  "https://widgets.tradingview-widget.com/w/en/tv-world-market-summary.js";
export const TV_WORLD_MARKET_SUMMARY_TAG = "tv-world-market-summary";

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
      () =>
        reject(new Error("TradingView world market summary failed to load")),
      { once: true }
    );
  });
}

/** Load the TradingView module once; the custom element upgrades in place. */
export function ensureTvWorldMarketSummaryScript(): Promise<void> {
  if (
    typeof customElements !== "undefined" &&
    customElements.get(TV_WORLD_MARKET_SUMMARY_TAG)
  ) {
    return Promise.resolve();
  }
  if (loading) return loading;
  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${TV_WORLD_MARKET_SUMMARY_SRC}"]`
  );
  loading = (
    existing
      ? waitForScript(existing)
      : new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.type = "module";
          script.src = TV_WORLD_MARKET_SUMMARY_SRC;
          script.onload = () => {
            script.setAttribute("data-tv-ready", "1");
            resolve();
          };
          script.onerror = () =>
            reject(
              new Error("TradingView world market summary failed to load")
            );
          document.head.appendChild(script);
        })
  ).catch(err => {
    loading = null;
    throw err;
  });
  return loading;
}

/**
 * TradingView `tv-world-market-summary` — world indices map + ranked list.
 * Fills the Market Overview slot next to the asset heatmap. Follows the
 * terminal theme (keyed, so a toggle rebuilds it in TradingView's other
 * theme); `.tv-world-summary-host` carries the matching Velaris colours.
 */
export default function TvWorldMarketSummary({
  className,
  meta,
}: {
  className?: string;
  meta?: ReactNode;
}) {
  const theme = useHtmlTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureTvWorldMarketSummaryScript().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Panel
      title="Market Overview"
      meta={meta}
      className={className}
      bodyClassName="min-h-0 overflow-hidden p-0"
      bare
      error={failed}
      onRetry={() => {
        setFailed(false);
        void ensureTvWorldMarketSummaryScript().catch(() => setFailed(true));
      }}
    >
      <div
        className="tv-world-summary-host"
        data-overview-view="summary"
        role="region"
        aria-label="World market summary"
      >
        <tv-world-market-summary
          key={theme}
          theme={theme}
          transparent
          style={{ display: "block", width: "100%", height: "100%" }}
        />
      </div>
    </Panel>
  );
}
