import { describe, expect, it } from "vitest";
import { BRAND_NAME } from "@/components/BrandMark";
import { ADMIN_KEY_STORAGE } from "@/lib/admin";
import { BETA_SESSION_KEY } from "@/lib/beta";
import { BRAND } from "./brand";

describe("Velaris identity", () => {
  it("is Velaris", () => {
    expect(BRAND).toBe("Velaris");
    expect(BRAND_NAME).toBe("Velaris");
  });

  it("stores sessions under Velaris keys", () => {
    expect(BETA_SESSION_KEY).toBe("velaris:beta-session");
    expect(ADMIN_KEY_STORAGE).toBe("velaris:admin-key");
  });
});
