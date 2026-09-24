import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(resolve(process.cwd(), file), "utf8");

/** Every TradingView web component the terminal mounts. */
const WEB_COMPONENT_WIDGETS = [
  "src/components/TvTickerTape.tsx",
  "src/components/macro/TvWorldMarketSummary.tsx",
  "src/components/macro/TvEconomicMap.tsx",
  "src/components/macro/TvForexTable.tsx",
];

describe("TradingView widgets follow day / night mode", () => {
  it("hands every web component the terminal theme and rebuilds it on toggle", () => {
    for (const file of WEB_COMPONENT_WIDGETS) {
      const src = read(file);
      expect(src, file).toContain("useHtmlTheme()");
      expect(src, file).toContain("theme={theme}");
      expect(src, file).toContain("key={theme}");
      expect(src, file).not.toContain('theme="dark"');
      expect(src, file).not.toContain('theme="light"');
    }
  });

  it("repaints every widget host Velaris white by day, same accents", () => {
    const css = read("src/index.css");
    const start = css.indexOf("html:not(.dark) .tv-ticker-host,");
    expect(start).toBeGreaterThan(-1);
    const block = css.slice(start, css.indexOf("}", start));
    expect(block).toContain("html:not(.dark) .tv-world-summary-host,");
    expect(block).toContain("html:not(.dark) .tv-economic-map-host {");
    expect(block).toContain("--tv-widget-background-color: #ffffff;");
    expect(block).toContain("--tv-widget-text-color: #191a21;");
    expect(block).toContain("background: #ffffff;");
    // Brand accents and the red / green map scale are shared with night.
    expect(block).not.toContain("--tv-widget-accent-color");
    expect(block).not.toContain("--tv-widget-positive-color");
    expect(block).not.toContain("#000000");

    expect(css).toMatch(
      /html:not\(\.dark\) \.tv-advanced-chart-host \.tradingview-widget-container__widget iframe \{[^}]*background: #ffffff;[^}]*color-scheme: light;/
    );
  });

  it("sets the theme before first paint from the JSON the toggle stores", () => {
    const html = read("index.html");
    expect(html).toContain("localStorage.getItem('ui:theme')");
    expect(html).toContain("JSON.parse(t)");
  });
});
