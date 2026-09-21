import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_GREEN } from "@/lib/brandColors";
import {
  MARKET_OVERVIEW_VIEW_KEY,
  MARKET_OVERVIEW_VIEWS,
  parseMarketOverviewView,
} from "./MarketOverview";
import {
  TV_WORLD_MARKET_SUMMARY_SRC,
  TV_WORLD_MARKET_SUMMARY_TAG,
} from "./TvWorldMarketSummary";

describe("Market Overview heatmap / world switch", () => {
  it("persists the view next to the other heatmap prefs", () => {
    expect(MARKET_OVERVIEW_VIEW_KEY).toBe("macro:heatmap:view");
    expect(MARKET_OVERVIEW_VIEWS).toEqual(["heatmap", "summary"]);
    expect(parseMarketOverviewView("heatmap")).toBe("heatmap");
    expect(parseMarketOverviewView("summary")).toBe("summary");
    expect(parseMarketOverviewView("map")).toBe("heatmap");
    expect(parseMarketOverviewView(null)).toBe("heatmap");
  });

  it("wires the TradingView snippet as a one-shot module custom element", () => {
    expect(TV_WORLD_MARKET_SUMMARY_SRC).toBe(
      "https://widgets.tradingview-widget.com/w/en/tv-world-market-summary.js"
    );
    expect(TV_WORLD_MARKET_SUMMARY_TAG).toBe("tv-world-market-summary");

    const widget = readFileSync(
      resolve(process.cwd(), "src/components/macro/TvWorldMarketSummary.tsx"),
      "utf8"
    );
    expect(widget).toContain('script.type = "module"');
    expect(widget).toContain("customElements.get(TV_WORLD_MARKET_SUMMARY_TAG)");
    expect(widget).toContain(`script[src="\${TV_WORLD_MARKET_SUMMARY_SRC}"]`);

    const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(html).not.toContain("tv-world-market-summary");
    expect(html).not.toContain(TV_WORLD_MARKET_SUMMARY_SRC);
  });

  it("locks both modes to the heatmap slot height", () => {
    const page = readFileSync(
      resolve(process.cwd(), "src/pages/MacroOverview.tsx"),
      "utf8"
    );
    expect(page).toContain(
      'className="h-[420px] max-h-[420px] min-h-[420px] overflow-hidden lg:h-[600px] lg:max-h-[600px] lg:min-h-[600px]"'
    );
  });

  it("paints the widget host Velaris black and #109757, not TV lime", () => {
    expect(BRAND_GREEN).toBe("#109757");
    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
    const start = css.indexOf(".tv-world-summary-host {");
    const end = css.indexOf(".tv-world-summary-host tv-world-market-summary");
    const block = css.slice(start, end);
    expect(block).toContain("--tv-widget-background-color: #000000;");
    expect(block).toContain("--tv-widget-hover-background-color: #000000;");
    expect(block).toContain("--tv-widget-accent-color: #109757;");
    expect(block).toContain("--tv-widget-positive-color: #109757;");
    expect(block).toContain(
      "--tv-widget-perf-scale-fill-positive-mid: #109757;"
    );
    expect(block).not.toContain("#22ab67");
    expect(block).not.toContain("#0a9950");
    expect(block).not.toContain("#056636");
    expect(block).not.toMatch(/#0ff\b|#00ffff|#32cd32|#00ff00/i);
  });
});
