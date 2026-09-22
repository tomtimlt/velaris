import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_NAV_ITEMS, chromeIndicatorKey, navSections } from "./nav";

describe("chromeIndicatorKey", () => {
  it("follows hover, then the open tray, then the route group", () => {
    expect(chromeIndicatorKey("FLOWS", "COMMAND", "COMMAND")).toBe("FLOWS");
    expect(chromeIndicatorKey(null, "LAB", "COMMAND")).toBe("LAB");
    expect(chromeIndicatorKey(null, null, "COMMAND")).toBe("COMMAND");
    expect(chromeIndicatorKey(null, null, null)).toBe(null);
  });
});

describe("two-tier nav (pro mode)", () => {
  const paths = (proEnabled: boolean) =>
    navSections(proEnabled).flatMap((s) => s.items.map((i) => i.path));

  it("keeps the eight core entries when pro is off", () => {
    expect(paths(false).sort()).toEqual(
      [
        "/",
        "/alerts",
        "/asset-overview",
        "/chart",
        "/daily-recap",
        "/economic-calendar",
        "/macro-world",
        "/market-live",
      ].sort()
    );
  });

  it("drops the all-pro EXPOSURE section but keeps every section with a core item", () => {
    const titles = navSections(false).map((s) => s.title);
    expect(titles).not.toContain("EXPOSURE");
    expect(titles).toContain("COMMAND");
    expect(titles).toContain("SIGNALS");
  });

  it("reveals every routed page when pro is on", () => {
    expect(paths(true)).toEqual(ALL_NAV_ITEMS.map((i) => i.path));
  });

  it("never removes routes: the tier only filters discoverability", () => {
    for (const path of paths(true)) {
      expect(ALL_NAV_ITEMS.some((i) => i.path === path)).toBe(true);
    }
    expect(paths(true).length).toBe(ALL_NAV_ITEMS.length);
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

  it("wires the PRO toggle into the chrome", () => {
    expect(chrome).toContain("useProMode");
    expect(chrome).toContain("aria-pressed={proMode}");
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
