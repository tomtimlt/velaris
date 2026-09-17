import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addUserAlert,
  addUserBacktestRun,
  connectionOk,
  createUser,
  createUserPreset,
  heartbeatUser,
  isUuid,
  listAllUserAlerts,
  listUserAlerts,
  listUserBacktestRuns,
  listUserPresets,
  listUserRows,
  listUserTriggers,
  loginUser,
  removeUserAlert,
} from "./accountStore";
import type { Alert } from "./alerts";
import type { SavedRun } from "./backtest/types";

function alert(over: Partial<Alert> = {}): Alert {
  return {
    id: "a1",
    assetKey: "EURUSD",
    kind: "price",
    direction: "above",
    threshold: 1.1,
    windowHours: 24,
    note: "",
    repeat: false,
    active: true,
    createdAt: "2026-08-26T00:00:00.000Z",
    lastTriggeredAt: null,
    lastPrice: null,
    ...over,
  };
}

function run(over: Partial<SavedRun> = {}): SavedRun {
  return {
    id: "r1",
    savedAt: Date.now(),
    asset: "EURUSD",
    range: "1Y",
    strategy: "smaCross",
    params: {},
    costBps: 1,
    stopAtr: 0,
    targetAtr: 0,
    metrics: {
      totalReturn: 0,
      cagr: 0,
      volatility: 0,
      sharpe: 0,
      sortino: 0,
      calmar: 0,
      maxDrawdown: 0,
      maxDrawdownBars: 0,
      winRate: 0,
      profitFactor: 0,
      expectancy: 0,
      payoff: 0,
      exposure: 0,
      trades: 0,
      barsPerYear: 0,
    },
    ...over,
  };
}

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
    expect(aPresets.map(p => p.name)).toEqual(["Default", "Tape"]);
    expect(bPresets.map(p => p.name)).toEqual(["Default"]);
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
      })
    );

    expect(await listUserRows()).toEqual([]);
    const minted = await createUser();
    expect((await listUserRows()).map(row => row.id)).toEqual([minted.id]);
  });

  it("recovers when users.json has a non-array users field", async () => {
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(".data", { recursive: true });
    await writeFile(
      join(".data", "users.json"),
      JSON.stringify({ users: null })
    );

    expect(await listUserRows()).toEqual([]);
    const minted = await createUser();
    expect((await listUserRows()).map(row => row.id)).toEqual([minted.id]);
  });

  it("heartbeat on an unknown id does not wipe minted users", async () => {
    const minted = await createUser();
    expect(await heartbeatUser("00000000-0000-4000-8000-000000000000")).toBe(
      false
    );
    expect((await listUserRows()).map(row => row.id)).toEqual([minted.id]);
  });

  it("heartbeat refreshes lastSeenAt", async () => {
    const user = await createUser();
    await loginUser(user.id);
    expect(await heartbeatUser(user.id)).toBe(true);
    expect(await heartbeatUser("00000000-0000-4000-8000-000000000000")).toBe(
      false
    );
  });

  it("never leaks one account's alerts or backtests to another", async () => {
    const alice = await createUser();
    const bob = await createUser();

    await addUserAlert(alice.id, alert());
    await addUserBacktestRun(alice.id, run());

    // The failure this guards against: Bob's terminal showing Alice's price
    // levels and saved runs because the store forgot to key by account.
    expect((await listUserAlerts(alice.id)).map(a => a.id)).toEqual(["a1"]);
    expect(await listUserAlerts(bob.id)).toEqual([]);
    expect((await listUserBacktestRuns(alice.id)).map(r => r.id)).toEqual([
      "r1",
    ]);
    expect(await listUserBacktestRuns(bob.id)).toEqual([]);
  });

  it("drops an alert's trigger history with it, only on its own account", async () => {
    const alice = await createUser();
    const bob = await createUser();
    await addUserAlert(alice.id, alert());
    await addUserAlert(bob.id, alert({ id: "b1" }));

    await removeUserAlert(alice.id, "a1");

    expect(await listUserAlerts(alice.id)).toEqual([]);
    expect((await listUserAlerts(bob.id)).map(a => a.id)).toEqual(["b1"]);
  });

  it("only surfaces accounts with alerts to the poller", async () => {
    const alice = await createUser();
    const bob = await createUser();
    await addUserAlert(alice.id, alert());

    const rows = await listAllUserAlerts();
    expect(rows.map(r => r.userId)).toEqual([alice.id]);
    expect(rows[0]?.alerts.map(a => a.id)).toEqual(["a1"]);
    expect(await listUserTriggers(bob.id)).toEqual([]);
  });
});
