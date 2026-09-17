import { describe, expect, it } from "vitest";
import { mergeUserState, type MergeableAccount } from "./accountMerge";

function user(
  over: Partial<MergeableAccount> & { id: string }
): MergeableAccount {
  return {
    createdAt: "2026-09-17T10:00:00.000Z",
    lastLoginAt: null,
    lastSeenAt: null,
    presets: [],
    alerts: [],
    triggers: [],
    backtestRuns: [],
    ...over,
  };
}

describe("mergeUserState", () => {
  it("keeps accounts that exist on only one side", () => {
    const disk = { users: [user({ id: "a" }), user({ id: "b" })] };
    const local = { users: [user({ id: "c" })] };
    const ids = mergeUserState(disk, local)
      .users.map(u => u.id)
      .sort();
    expect(ids).toEqual(["a", "b", "c"]);
  });

  it("does not let an empty local snapshot wipe disk", () => {
    const disk = { users: [user({ id: "kept" })] };
    const local = { users: [] };
    expect(mergeUserState(disk, local).users.map(u => u.id)).toEqual(["kept"]);
  });

  it("keeps the later lastSeenAt when the same id appears twice", () => {
    const disk = {
      users: [user({ id: "u", lastSeenAt: "2026-09-17T12:00:00.000Z" })],
    };
    const local = {
      users: [user({ id: "u", lastSeenAt: "2026-09-17T12:59:00.000Z" })],
    };
    expect(mergeUserState(disk, local).users[0]?.lastSeenAt).toBe(
      "2026-09-17T12:59:00.000Z"
    );
  });
});
