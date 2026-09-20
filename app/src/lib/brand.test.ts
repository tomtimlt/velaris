import { describe, expect, it } from "vitest";
import { BRAND } from "./brand";

describe("BRAND", () => {
  it("is Velaris", () => {
    expect(BRAND).toBe("Velaris");
  });
});
