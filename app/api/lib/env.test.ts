import { afterEach, describe, expect, it } from "vitest";
import { adminConfigured, adminKeyMatches } from "./env";

const original = process.env.ADMIN_KEY;

afterEach(() => {
  if (original === undefined) delete process.env.ADMIN_KEY;
  else process.env.ADMIN_KEY = original;
});

describe("adminKeyMatches", () => {
  it("rejects every input when ADMIN_KEY is unset", () => {
    delete process.env.ADMIN_KEY;
    expect(adminConfigured()).toBe(false);
    expect(adminKeyMatches("anything")).toBe(false);
  });

  it("trims whitespace on both sides", () => {
    process.env.ADMIN_KEY = " secret ";
    expect(adminConfigured()).toBe(true);
    expect(adminKeyMatches("secret")).toBe(true);
    expect(adminKeyMatches(" secret\n")).toBe(true);
    expect(adminKeyMatches("other")).toBe(false);
  });
});
