import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_GREEN } from "@/lib/brandColors";
import { TV_ECONOMIC_MAP_SRC, TV_ECONOMIC_MAP_TAG } from "./TvEconomicMap";

const read = (file: string) => readFileSync(resolve(process.cwd(), file), "utf8");

describe("Macro Stats economic map", () => {
  it("loads TradingView's snippet once, through the shared module loader", () => {
    expect(TV_ECONOMIC_MAP_SRC).toBe(
      "https://widgets.tradingview-widget.com/w/en/tv-economic-map.js"
    );
    expect(TV_ECONOMIC_MAP_TAG).toBe("tv-economic-map");

    const widget = read("src/components/macro/TvEconomicMap.tsx");
    expect(widget).toContain(
      "ensureTvWidget(TV_ECONOMIC_MAP_TAG, TV_ECONOMIC_MAP_SRC)"
    );
    expect(widget).toContain("<tv-economic-map");

    const html = read("index.html");
    expect(html).not.toContain(TV_ECONOMIC_MAP_TAG);
    expect(html).not.toContain(TV_ECONOMIC_MAP_SRC);
  });

  it("leads the page as the featured panel, above the country KPIs", () => {
    const page = read("src/pages/MacroData.tsx");
    const map = page.indexOf("<TvEconomicMap");
    expect(map).toBeGreaterThan(-1);
    expect(map).toBeLessThan(page.indexOf('title="Economy Overview"'));

    const widget = read("src/components/macro/TvEconomicMap.tsx");
    expect(widget).toContain('"ui-card-featured"');
    const css = read("src/index.css");
    expect(css).toContain(".ui-card-featured {");
    expect(css).toContain(".dark .ui-card-featured:hover");
  });

  it("paints the widget host in Velaris surfaces and #109757, not TV lime", () => {
    expect(BRAND_GREEN).toBe("#109757");
    const css = read("src/index.css");
    const start = css.indexOf(".tv-economic-map-host {");
    const end = css.indexOf(".tv-economic-map-host tv-economic-map");
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const block = css.slice(start, end);
    expect(block).toContain(
      "--tv-widget-background-color: rgb(var(--bg-panel));"
    );
    expect(block).toContain("--tv-widget-text-color: rgb(var(--text-primary));");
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
