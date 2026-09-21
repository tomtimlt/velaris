import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_GREEN } from "@/lib/brandColors";
import {
  TV_ADVANCED_CHART_CONFIG,
  TV_ADVANCED_CHART_OVERRIDES,
  TV_ADVANCED_CHART_SRC,
  TV_ADVANCED_CHART_STUDIES_OVERRIDES,
  TV_CHART_DOWN,
} from "./TvAdvancedChart";

const root = process.cwd();
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

describe("TradingView Advanced Chart on /chart", () => {
  it("uses the official embed snippet with Velaris black", () => {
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
    expect(TV_ADVANCED_CHART_CONFIG.loading_screen.backgroundColor).toBe("#000000");
    expect(TV_ADVANCED_CHART_OVERRIDES["paneProperties.background"]).toBe("#000000");
    expect(TV_ADVANCED_CHART_OVERRIDES["paneProperties.backgroundType"]).toBe("solid");
    expect(TV_ADVANCED_CHART_OVERRIDES["mainSeriesProperties.candleStyle.upColor"]).toBe(
      BRAND_GREEN,
    );
    expect(TV_ADVANCED_CHART_OVERRIDES["mainSeriesProperties.candleStyle.downColor"]).toBe(
      TV_CHART_DOWN,
    );
    expect(TV_ADVANCED_CHART_STUDIES_OVERRIDES["volume.volume.color.1"]).toBe(BRAND_GREEN);
    expect(TV_CHART_DOWN).toBe("#D62839");
    expect(JSON.stringify(TV_ADVANCED_CHART_CONFIG)).not.toContain("#0F0F0F");
    expect(JSON.stringify(TV_ADVANCED_CHART_CONFIG)).not.toContain("#089981");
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
