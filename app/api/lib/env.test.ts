import { afterEach, describe, expect, it } from "vitest";
import { adminConfigured, adminKeyMatches, uuidAuthRequired } from "./env";

const originalAdmin = process.env.ADMIN_KEY;
const originalVercel = process.env.VERCEL;
const originalRequire = process.env.REQUIRE_UUID_AUTH;

afterEach(() => {
  if (originalAdmin === undefined) delete process.env.ADMIN_KEY;
  else process.env.ADMIN_KEY = originalAdmin;
  if (originalVercel === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = originalVercel;
  if (originalRequire === undefined) delete process.env.REQUIRE_UUID_AUTH;
  else process.env.REQUIRE_UUID_AUTH = originalRequire;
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

describe("uuidAuthRequired", () => {
  it("does not require a UUID on Vercel by default", () => {
    process.env.VERCEL = "1";
    delete process.env.REQUIRE_UUID_AUTH;
    expect(uuidAuthRequired()).toBe(false);
  });

  it("requires a UUID only when REQUIRE_UUID_AUTH=1", () => {
    delete process.env.VERCEL;
    process.env.REQUIRE_UUID_AUTH = "1";
    expect(uuidAuthRequired()).toBe(true);
  });
});
