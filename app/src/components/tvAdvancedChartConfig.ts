export const TV_CHART_GRID = "rgba(99, 99, 99, 0.2)";
/** Day grid — TradingView's own light hairline. */
export const TV_CHART_GRID_LIGHT = "rgba(46, 46, 46, 0.06)";

/** Chart canvas + toolbar surface per terminal theme. */
export const TV_CHART_SURFACE = { dark: "#000000", light: "#FFFFFF" } as const;

type ChartTheme = keyof typeof TV_CHART_SURFACE;

/**
 * Official Advanced Chart embed (embed-widget-advanced-chart.js) only reads
 * a flat, documented set of keys — `overrides` / `studies_overrides` /
 * `loading_screen` belong to the separate self-hosted Charting Library API
 * and are silently rejected here, which was tipping the whole widget into
 * TradingView's static-snapshot fallback (plain white chart, no toolbars).
 * Keep to `theme` / `backgroundColor` / `toolbar_bg` / `gridColor` for the
 * Velaris look: black at night, white by day.
 */
export function tvAdvancedChartConfig(theme: ChartTheme) {
  return {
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
    theme,
    timezone: "Etc/UTC",
    backgroundColor: TV_CHART_SURFACE[theme],
    toolbar_bg: TV_CHART_SURFACE[theme],
    gridColor: theme === "dark" ? TV_CHART_GRID : TV_CHART_GRID_LIGHT,
    watchlist: [] as string[],
    withdateranges: true,
    compareSymbols: [] as string[],
    support_host: "https://www.tradingview.com",
    studies: [] as string[],
    autosize: true,
  };
}

/** Night config — the terminal's default theme. */
export const TV_ADVANCED_CHART_CONFIG = tvAdvancedChartConfig("dark");
