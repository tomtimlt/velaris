import { useEffect, useRef } from "react";

export const TV_ADVANCED_CHART_SRC =
  "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";

export const TV_CHART_GRID = "rgba(99, 99, 99, 0.2)";

/**
 * Official Advanced Chart embed (embed-widget-advanced-chart.js) only reads
 * a flat, documented set of keys — `overrides` / `studies_overrides` /
 * `loading_screen` belong to the separate self-hosted Charting Library API
 * and are silently rejected here, which was tipping the whole widget into
 * TradingView's static-snapshot fallback (plain white chart, no toolbars).
 * Keep to `backgroundColor` / `toolbar_bg` / `gridColor` for the dark look.
 */
export const TV_ADVANCED_CHART_CONFIG = {
  allow_symbol_change: true,
  calendar: false,
  details: true,
  hide_side_toolbar: false,
  hide_top_toolbar: false,
  hide_legend: false,
  hide_volume: false,
  hotlist: true,
  interval: "D",
  locale: "en",
  save_image: true,
  style: "1",
  symbol: "NASDAQ:AAPL",
  theme: "dark",
  timezone: "Etc/UTC",
  backgroundColor: "#000000",
  toolbar_bg: "#000000",
  gridColor: TV_CHART_GRID,
  watchlist: [] as string[],
  withdateranges: true,
  compareSymbols: [] as string[],
  support_host: "https://www.tradingview.com",
  studies: [] as string[],
  autosize: true,
};

const COPYRIGHT_HREF = "https://www.tradingview.com/symbols/NASDAQ-AAPL/";

/**
 * TradingView Advanced Chart embed. The snippet script reads JSON from its
 * own node and injects one iframe into this container — it is not a head
 * module, so we mount it here once per page lifetime and tear it down on
 * leave. Strict Mode remounts still leave a single live script.
 */
export default function TvAdvancedChart() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    host.replaceChildren();

    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.height = "100%";
    widget.style.width = "100%";
    widget.style.background = "#000000";

    const copyright = document.createElement("div");
    copyright.className = "tradingview-widget-copyright";
    const link = document.createElement("a");
    link.href = COPYRIGHT_HREF;
    link.rel = "noopener nofollow";
    link.target = "_blank";
    const label = document.createElement("span");
    label.className = "blue-text";
    label.textContent = "AAPL stock chart";
    link.append(label);
    const mark = document.createElement("span");
    mark.className = "trademark";
    mark.textContent = " by TradingView";
    copyright.append(link, mark);

    const script = document.createElement("script");
    script.src = TV_ADVANCED_CHART_SRC;
    script.type = "text/javascript";
    script.async = true;
    script.dataset.tvAdvancedChart = "1";
    script.text = JSON.stringify(TV_ADVANCED_CHART_CONFIG);

    host.append(widget, copyright, script);

    return () => {
      host.replaceChildren();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="tradingview-widget-container tv-advanced-chart-host"
      data-tv-advanced-chart="host"
      role="region"
      aria-label="TradingView advanced chart"
      style={{ height: "100%", width: "100%", background: "#000000" }}
    />
  );
}
