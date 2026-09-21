import { describe, expect, it } from "vitest";
import { BRAND_NAME } from "@/components/BrandMark";
import { ADMIN_KEY_STORAGE } from "@/lib/admin";
import { BETA_SESSION_KEY, TERMINAL_ENTERED_KEY } from "@/lib/beta";
import {
  BRAND_GREEN,
  BRAND_GREEN_NEON,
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
  });
});
