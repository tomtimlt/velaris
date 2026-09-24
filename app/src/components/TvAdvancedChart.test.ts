import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_GREEN } from "@/lib/brandColors";
import { TV_ADVANCED_CHART_SRC } from "./TvAdvancedChart";
import {
  TV_ADVANCED_CHART_CONFIG,
  TV_CHART_GRID_LIGHT,
  tvAdvancedChartConfig,
} from "./tvAdvancedChartConfig";

const root = process.cwd();
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

describe("TradingView Advanced Chart on /chart", () => {
  it("uses the official embed snippet with Velaris black, only documented keys", () => {
    expect(TV_ADVANCED_CHART_SRC).toBe(
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"
    );
    expect(TV_ADVANCED_CHART_CONFIG.backgroundColor).toBe("#000000");
    expect(TV_ADVANCED_CHART_CONFIG.backgroundColor).not.toBe("#0F0F0F");
    expect(TV_ADVANCED_CHART_CONFIG.theme).toBe("dark");
    expect(TV_ADVANCED_CHART_CONFIG.autosize).toBe(true);
    expect(TV_ADVANCED_CHART_CONFIG.allow_symbol_change).toBe(true);
    expect(TV_ADVANCED_CHART_CONFIG.hotlist).toBe(true);
    expect(TV_ADVANCED_CHART_CONFIG.hide_volume).toBe(false);
    expect(TV_ADVANCED_CHART_CONFIG.hide_side_toolbar).toBe(false);
    expect(TV_ADVANCED_CHART_CONFIG.hide_top_toolbar).toBe(false);
    expect(TV_ADVANCED_CHART_CONFIG.symbol).toBe("NASDAQ:AAPL");
    expect(TV_ADVANCED_CHART_CONFIG.toolbar_bg).toBe("#000000");
    expect(JSON.stringify(TV_ADVANCED_CHART_CONFIG)).not.toContain("#0F0F0F");
    // `overrides` / `studies_overrides` / `loading_screen` are Charting
    // Library-only keys the embed widget doesn't understand — including
    // them tipped the widget into TradingView's static fallback render.
    expect(TV_ADVANCED_CHART_CONFIG).not.toHaveProperty("overrides");
    expect(TV_ADVANCED_CHART_CONFIG).not.toHaveProperty("studies_overrides");
    expect(TV_ADVANCED_CHART_CONFIG).not.toHaveProperty("loading_screen");
  });

  it("switches the embed to TradingView's light theme on Velaris white by day", () => {
    const day = tvAdvancedChartConfig("light");
    expect(day.theme).toBe("light");
    expect(day.backgroundColor).toBe("#FFFFFF");
    expect(day.toolbar_bg).toBe("#FFFFFF");
    expect(day.gridColor).toBe(TV_CHART_GRID_LIGHT);
    expect(day).not.toHaveProperty("overrides");
    expect(day).not.toHaveProperty("studies_overrides");
    expect(day).not.toHaveProperty("loading_screen");
    // Same chart either way — only the look changes.
    const LOOK = ["theme", "backgroundColor", "toolbar_bg", "gridColor"];
    const chartOnly = (cfg: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(cfg).filter(([k]) => !LOOK.includes(k)));
    expect(chartOnly(day)).toEqual(chartOnly(TV_ADVANCED_CHART_CONFIG));

    const widget = read("src/components/TvAdvancedChart.tsx");
    expect(widget).toContain("useHtmlTheme()");
    expect(widget).toContain("JSON.stringify(tvAdvancedChartConfig(theme))");
    expect(widget).toContain("}, [theme, surface]);");
    expect(widget).not.toContain('background: "#000000"');
  });

  it("mounts the snippet script once in the page, not in index.html", () => {
    const widget = read("src/components/TvAdvancedChart.tsx");
    expect(widget).toContain("TV_ADVANCED_CHART_SRC");
    expect(widget).toContain("dataset.tvAdvancedChart");
    expect(widget).toContain("host.replaceChildren()");
    expect(widget).toContain("script.async = true");
    expect(widget.match(/TV_ADVANCED_CHART_SRC/g)?.length).toBeGreaterThanOrEqual(2);

    const html = read("index.html");
    expect(html).not.toContain("embed-widget-advanced-chart.js");
    expect(html).not.toContain("tradingview-widget-container");
  });

  it("fills the /chart route and drops the Highcharts workspace", () => {
    const page = read("src/pages/Chart.tsx");
    const layout = read("src/components/Layout.tsx");
    expect(page).toContain("TvAdvancedChart");
    expect(page).toContain("h-full");
    expect(page).toContain("w-full");
    expect(page).not.toContain("ChartWorkspace");
    expect(page).not.toContain("ChartLayoutGrid");
    expect(page).not.toContain("highcharts");
    expect(layout).toContain('pathname === "/chart"');
  });

  it("paints the host Velaris black and attribution #109757", () => {
    expect(BRAND_GREEN).toBe("#109757");
    const css = read("src/index.css");
    const start = css.indexOf(".tv-advanced-chart-host {");
    expect(start).toBeGreaterThanOrEqual(0);
    const block = css.slice(start, start + 900);
    expect(block).toContain("background: #000000;");
    expect(block).toContain("color: #109757;");
    expect(block).not.toContain("#0F0F0F");
    expect(block).not.toContain("#22ab67");
  });

  it("hides the TradingView attribution link without removing it from the DOM", () => {
    const widget = read("src/components/TvAdvancedChart.tsx");
    expect(widget).toContain('copyright.className = "tradingview-widget-copyright"');
    expect(widget).toContain("host.append(widget, copyright, script)");

    const css = read("src/index.css");
    const start = css.indexOf(".tv-advanced-chart-host .tradingview-widget-copyright {");
    expect(start).toBeGreaterThanOrEqual(0);
    const block = css.slice(start, start + 200);
    expect(block).toContain("display: none;");
  });
});
