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
});
