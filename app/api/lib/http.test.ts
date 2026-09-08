import { afterEach, describe, expect, it } from "vitest";
import { cached, clearHttpCache } from "./http";

afterEach(() => {
  clearHttpCache();
});

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("cached", () => {
  it("coalesces concurrent misses onto one upstream call", async () => {
    let n = 0;
    const fetcher = async () => {
      n += 1;
      await delay(30);
      return n;
    };
    const [a, b, c] = await Promise.all([
      cached("coalesce", 10_000, fetcher),
      cached("coalesce", 10_000, fetcher),
      cached("coalesce", 10_000, fetcher),
    ]);
    expect(n).toBe(1);
    expect(a.data).toBe(1);
    expect(b.data).toBe(1);
    expect(c.data).toBe(1);
    expect(a.stale).toBe(false);
  });

  it("returns the expired hit immediately and refreshes in the background", async () => {
    let n = 0;
    const fetcher = async () => {
      n += 1;
      await delay(40);
      return n;
    };
    await cached("swr", 1, fetcher);
    await delay(5);
    const stale = await cached("swr", 1, fetcher);
    expect(stale.stale).toBe(true);
    expect(stale.data).toBe(1);
    await delay(50);
    const fresh = await cached("swr", 10_000, fetcher);
    expect(fresh.stale).toBe(false);
    expect(fresh.data).toBe(2);
    expect(n).toBe(2);
  });

  it("rethrows when a cold miss fails", async () => {
    await expect(cached("boom", 1000, async () => Promise.reject(new Error("down")))).rejects.toThrow("down");
  });
});
