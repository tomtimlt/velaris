import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_NAV_ITEMS, NAV_SECTIONS, chromeIndicatorKey, mnemonic } from "./nav";

describe("chromeIndicatorKey", () => {
  it("follows hover, then the open tray, then the route group", () => {
    expect(chromeIndicatorKey("FLOWS", "COMMAND", "COMMAND")).toBe("FLOWS");
    expect(chromeIndicatorKey(null, "RESEARCH", "COMMAND")).toBe("RESEARCH");
    expect(chromeIndicatorKey(null, null, "COMMAND")).toBe("COMMAND");
    expect(chromeIndicatorKey(null, null, null)).toBe(null);
  });
});

describe("nav listing", () => {
  const listed = NAV_SECTIONS.flatMap((s) => s.items.map((i) => i.path));

  it("lists the seventeen market entries", () => {
    expect(listed.sort()).toEqual(
      [
        "/",
        "/article-feed",
        "/asset-overview",
        "/chart",
        "/cot",
        "/daily-recap",
        "/direction-overview",
        "/dmx",
        "/economic-calendar",
        "/interest-rates",
        "/macro-data",
        "/macro-world",
        "/market-live",
        "/polymarket-radar",
        "/risk",
        "/seasonality",
        "/trend",
      ].sort()
    );
  });

  it("unlists the power pages but keeps them routed", () => {
    const unlisted = ALL_NAV_ITEMS.map((i) => i.path).filter(
      (p) => !listed.includes(p)
    );
    expect(unlisted.sort()).toEqual(
      [
        "/ai-bias",
        "/asset-correlation",
        "/backtest",
        "/microstructure",
        "/pair-trading",
        "/stat-lab",
      ].sort()
    );
  });

  it("keeps every section that still has a listed item", () => {
    expect(NAV_SECTIONS.map((s) => s.title)).toEqual([
      "COMMAND",
      "FLOWS",
      "EXPOSURE",
      "RESEARCH",
    ]);
  });
});

describe("command chrome parallelograms", () => {
  const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
  const chrome = readFileSync(
    resolve(process.cwd(), "src/components/CommandChrome.tsx"),
    "utf8"
  );

  it("skews tracks and counter-skews labels with no radius", () => {
    expect(css).toMatch(
      /\.chrome-para \{[\s\S]*?skewX\(var\(--chrome-skew\)\)/
    );
    expect(css).toMatch(
      /\.chrome-para-inner \{[\s\S]*?skewX\(calc\(-1 \* var\(--chrome-skew\)\)\)/
    );
    expect(css).toMatch(/\.chrome-para \{[\s\S]*?border-radius:\s*0;/);
    expect(css).toMatch(/\.chrome-para-track \{[\s\S]*?border-radius:\s*0;/);
  });

  it("carries no PRO toggle — the power pages are unlisted, not gated", () => {
    expect(chrome).not.toContain("useProMode");
    expect(chrome).not.toContain("aria-pressed={proMode}");
  });

  it("does not round the nav cluster or Terminal / Monitor", () => {
    expect(chrome).toContain("chrome-para chrome-para-track");
    expect(chrome).toContain("chrome-para-thumb");
    expect(chrome).not.toMatch(/rounded-full bg-bg-input\/70/);
    expect(chrome).not.toMatch(/overflow-hidden rounded-full bg-bg-input/);
    expect(chrome).not.toMatch(/layoutId="chrome-group-thumb"/);
    expect(chrome).not.toMatch(/layoutId="chrome-mode-thumb"/);
  });
});

describe("mnemonic", () => {
  it("builds four-letter desk codes from page labels", () => {
    expect(mnemonic("Macro Pulse")).toBe("MPLS");
    expect(mnemonic("Rates")).toBe("RTS");
    expect(mnemonic("COT")).toBe("COT");
    expect(mnemonic("Polymarket Radar")).toBe("PRDR");
  });
});
