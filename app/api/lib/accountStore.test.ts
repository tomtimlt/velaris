import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  connectionOk,
  createUser,
  createUserPreset,
  heartbeatUser,
  isUuid,
  listUserPresets,
  listUserRows,
  loginUser,
} from "./accountStore";

let dir: string;
let originalCwd: string;

beforeEach(async () => {
  originalCwd = process.cwd();
  dir = await mkdtemp(join(tmpdir(), "accounts-test-"));
  process.chdir(dir);
});

afterEach(async () => {
  process.chdir(originalCwd);
  await rm(dir, { recursive: true, force: true });
});

describe("accountStore", () => {
  it("mints a UUID account and lists it as never connected", async () => {
    const user = await createUser();
    expect(isUuid(user.id)).toBe(true);
    expect(user.presets[0]?.name).toBe("Default");

    const rows = await listUserRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(user.id);
    expect(rows[0]?.connected).toBe(false);
  });

  it("rejects unknown keys and marks a real login as connected", async () => {
    expect(await loginUser("not-a-uuid")).toBeNull();
    const user = await createUser();
    expect(await loginUser("00000000-0000-4000-8000-000000000000")).toBeNull();

    const signedIn = await loginUser(user.id);
    expect(signedIn?.lastLoginAt).toBeTruthy();
    expect(connectionOk(signedIn!)).toBe(true);

    const rows = await listUserRows();
    expect(rows[0]?.connected).toBe(true);
  });

  it("keeps presets on the account that created them", async () => {
    const a = await createUser();
    const b = await createUser();
    await createUserPreset(a.id, "Tape", ["/market-live"]);

    const aPresets = await listUserPresets(a.id);
    const bPresets = await listUserPresets(b.id);
    expect(aPresets.map((p) => p.name)).toEqual(["Default", "Tape"]);
    expect(bPresets.map((p) => p.name)).toEqual(["Default"]);
  });

  it("omits leftover non-UUID accounts from the admin table", async () => {
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(".data", { recursive: true });
    await writeFile(
      join(".data", "users.json"),
      JSON.stringify({
        users: [
          {
            id: "julian",
            createdAt: "2026-09-05T08:48:15.772Z",
            lastLoginAt: null,
            lastSeenAt: null,
            presets: [],
          },
        ],
      }),
    );

    expect(await listUserRows()).toEqual([]);
    const minted = await createUser();
    expect((await listUserRows()).map((row) => row.id)).toEqual([minted.id]);
  });

  it("heartbeat refreshes lastSeenAt", async () => {
    const user = await createUser();
    await loginUser(user.id);
    expect(await heartbeatUser(user.id)).toBe(true);
    expect(await heartbeatUser("00000000-0000-4000-8000-000000000000")).toBe(false);
  });
});
