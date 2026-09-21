import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_NAME } from "@/components/BrandMark";
import { ADMIN_KEY_STORAGE } from "@/lib/admin";
import { BETA_SESSION_KEY, TERMINAL_ENTERED_KEY } from "@/lib/beta";
import {
  BRAND_GREEN,
  BRAND_GREEN_NEON,
  BUTTON_NEON_SHADOW,
  accentButtonStyle,
} from "@/lib/brandColors";
import { MAP_THEME } from "@/components/monitor/layers/layerStyles";
import { brand } from "@/pages/auth/palette";
import { BRAND } from "./brand";

describe("Velaris identity", () => {
  it("is Velaris", () => {
    expect(BRAND).toBe("Velaris");
    expect(BRAND_NAME).toBe("Velaris");
  });

  it("stores sessions under Velaris keys", () => {
    expect(BETA_SESSION_KEY).toBe("velaris:beta-session");
    expect(TERMINAL_ENTERED_KEY).toBe("velaris:terminal-entered");
    expect(ADMIN_KEY_STORAGE).toBe("velaris:admin-key");
  });

  it("uses #109757 as the brand green, with a neon sibling for buttons", () => {
    expect(BRAND_GREEN).toBe("#109757");
    expect(BRAND_GREEN_NEON).toBe("#14E08A");
    expect(accentButtonStyle(true).background).toBe(BRAND_GREEN_NEON);
    expect(accentButtonStyle(false).background).toBe(BRAND_GREEN);
    expect(accentButtonStyle(true).boxShadow).toBe(BUTTON_NEON_SHADOW);
    expect(BUTTON_NEON_SHADOW).toBe(
      "0 0 6px rgba(20, 224, 138, 0.5), 0 0 16px rgba(16, 151, 87, 0.32), 0 0 28px rgba(20, 224, 138, 0.14)"
    );
  });

  it("paints dark surfaces, chrome, globe, and landing black as #000000", () => {
    expect(brand.black).toBe("#000000");
    expect(brand.dark).toBe("#000000");
    expect(brand.accent).toBe(BRAND_GREEN);
    expect(MAP_THEME.dark.background).toBe("#000000");
    expect(MAP_THEME.dark.fillDefault).toBe("#000000");
    expect(MAP_THEME.dark.labelHalo).toBe("#000000");
    expect(MAP_THEME.light.background).not.toBe("#000000");

    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
    const darkBlock = css.slice(css.indexOf("  .dark {"), css.indexOf("  html {"));
    expect(darkBlock).toMatch(/--bg-app:\s*0 0 0;/);
    expect(darkBlock).toMatch(/--bg-panel:\s*0 0 0;/);
    expect(darkBlock).toMatch(/--bg-panel-raised:\s*0 0 0;/);
    expect(darkBlock).toMatch(/--bg-input:\s*0 0 0;/);
    expect(darkBlock).toContain("--chart-plot-bg: #000000;");
    expect(css).toContain(".dark .ui-glass-soft");
    expect(css).toMatch(/\.tv-ticker-host \{[\s\S]*?--tv-widget-hover-background-color: #000000;/);
    expect(css).not.toMatch(/\.tv-ticker-host \{[\s\S]*?#111111/);
    expect(css).toMatch(
      /\.tv-world-summary-host \{[\s\S]*?--tv-widget-background-color: #000000;/
    );
    expect(css).toMatch(
      /\.tv-world-summary-host \{[\s\S]*?--tv-widget-accent-color: #109757;/
    );
    expect(css).toMatch(
      /\.tv-world-summary-host \{[\s\S]*?--tv-widget-perf-scale-fill-positive-mid: #109757;/
    );
    expect(css).not.toMatch(/\.tv-world-summary-host \{[\s\S]*?#22ab67/);
    expect(css).not.toMatch(/\.tv-world-summary-host \{[\s\S]*?#0a9950/);
    expect(css).not.toMatch(/\.tv-world-summary-host \{[\s\S]*?#00ffff/);
    expect(css).not.toMatch(/\.tv-world-summary-host \{[\s\S]*?#32cd32/);
  });
});
