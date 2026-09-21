import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { chromeIndicatorKey } from "./nav";

describe("chromeIndicatorKey", () => {
  it("follows hover, then the open tray, then the route group", () => {
    expect(chromeIndicatorKey("FLOWS", "COMMAND", "COMMAND")).toBe("FLOWS");
    expect(chromeIndicatorKey(null, "LAB", "COMMAND")).toBe("LAB");
    expect(chromeIndicatorKey(null, null, "COMMAND")).toBe("COMMAND");
    expect(chromeIndicatorKey(null, null, null)).toBe(null);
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

  it("does not round the nav cluster or Terminal / Monitor", () => {
    expect(chrome).toContain("chrome-para chrome-para-track");
    expect(chrome).toContain("chrome-para-thumb");
    expect(chrome).not.toMatch(/rounded-full bg-bg-input\/70/);
    expect(chrome).not.toMatch(/overflow-hidden rounded-full bg-bg-input/);
    expect(chrome).not.toMatch(/layoutId="chrome-group-thumb"/);
    expect(chrome).not.toMatch(/layoutId="chrome-mode-thumb"/);
  });
});
