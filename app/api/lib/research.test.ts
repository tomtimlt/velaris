import { describe, expect, it } from "vitest";
import { buildRecaps, sessionBrief, sessionOf } from "./research";
import type { FeedItem } from "./rss";

function item(ts: string, title: string, urgent = false): FeedItem {
  return { title, url: `https://x/${encodeURIComponent(title)}`, ts, source: "Test", urgent };
}

describe("sessionOf", () => {
  it("splits the day into Asia, Europe and US", () => {
    expect(sessionOf("2026-08-26T02:00:00Z")).toEqual({ date: "2026-08-26", session: "asia" });
    expect(sessionOf("2026-08-26T09:00:00Z")).toEqual({ date: "2026-08-26", session: "europe" });
    expect(sessionOf("2026-08-26T15:00:00Z")).toEqual({ date: "2026-08-26", session: "us" });
  });

  it("files the late evening under the next day's Asian session", () => {
    // The FX week opens with Sydney around 21:00 UTC.
    expect(sessionOf("2026-08-26T22:30:00Z")).toEqual({ date: "2026-08-27", session: "asia" });
  });

  it("rolls the month at the boundary", () => {
    expect(sessionOf("2026-08-31T23:00:00Z")).toEqual({ date: "2026-09-01", session: "asia" });
  });

  it("puts the session edges on the right side", () => {
    expect(sessionOf("2026-08-26T06:59:00Z").session).toBe("asia");
    expect(sessionOf("2026-08-26T07:00:00Z").session).toBe("europe");
    expect(sessionOf("2026-08-26T12:59:00Z").session).toBe("europe");
    expect(sessionOf("2026-08-26T13:00:00Z").session).toBe("us");
  });
});

describe("buildRecaps", () => {
  const feed: FeedItem[] = [
    item("2026-08-26T15:00:00Z", "Nasdaq slides before Nvidia earnings"),
    item("2026-08-26T16:00:00Z", "Fed holds rates steady", true),
    item("2026-08-26T09:00:00Z", "UK retail sales collapse"),
    item("2026-08-26T02:00:00Z", "Oil falls on Iran thaw"),
  ];

  it("makes one recap per session present", () => {
    const out = buildRecaps(feed);
    expect(out.map((r) => r.session)).toEqual(["us", "europe", "asia"]);
    expect(out.every((r) => r.date === "2026-08-26")).toBe(true);
  });

  it("leads with the session's urgent headline, not merely the newest", () => {
    const us = buildRecaps(feed).find((r) => r.session === "us")!;
    expect(us.headline).toBe("Fed holds rates steady");
  });

  it("falls back to the newest when nothing is urgent", () => {
    const quiet = [
      item("2026-08-26T14:00:00Z", "Older story"),
      item("2026-08-26T16:00:00Z", "Newer story"),
    ];
    expect(buildRecaps(quiet)[0].headline).toBe("Newer story");
  });

  it("collects the tags of everything in the session", () => {
    const us = buildRecaps(feed).find((r) => r.session === "us")!;
    const ids = us.tags.map((t) => t.id);
    expect(ids).toContain("NDX");
    expect(ids).toContain("USD");
  });

  it("orders newest day first, latest session first within a day", () => {
    const across = [
      item("2026-08-25T15:00:00Z", "Yesterday US"),
      item("2026-08-26T02:00:00Z", "Today Asia"),
      item("2026-08-26T15:00:00Z", "Today US"),
    ];
    expect(buildRecaps(across).map((r) => r.id)).toEqual([
      "2026-08-26-us",
      "2026-08-26-asia",
      "2026-08-25-us",
    ]);
  });

  it("counts everything but caps the items it carries", () => {
    const many = Array.from({ length: 20 }, (_, i) =>
      item(`2026-08-26T15:${String(i).padStart(2, "0")}:00Z`, `Story ${i}`),
    );
    const [r] = buildRecaps(many);
    expect(r.count).toBe(20);
    expect(r.items.length).toBeLessThanOrEqual(12);
  });

  it("skips items with an unusable timestamp rather than grouping them wrongly", () => {
    const out = buildRecaps([item("not-a-date", "Broken"), ...feed]);
    expect(out.reduce((a, r) => a + r.count, 0)).toBe(feed.length);
  });

  it("is empty for an empty feed", () => {
    expect(buildRecaps([])).toEqual([]);
  });
});

describe("sessionBrief", () => {
  it("joins the lead headlines into a short recap", () => {
    expect(sessionBrief([{ title: "Fed holds rates." }, { title: "Nasdaq slides" }])).toBe(
      "Fed holds rates. Nasdaq slides.",
    );
  });

  it("is empty when there are no titles", () => {
    expect(sessionBrief([])).toBe("");
  });
});

describe("buildRecaps thresholds", () => {
  it("drops a session too thin to summarise", () => {
    const thin = [
      item("2026-08-24T15:00:00Z", "Lone story"),
      item("2026-08-26T15:00:00Z", "A"),
      item("2026-08-26T15:01:00Z", "B"),
      item("2026-08-26T15:02:00Z", "C"),
    ];
    // Default keeps everything; the threshold is opt-in.
    expect(buildRecaps(thin)).toHaveLength(2);
    expect(buildRecaps(thin, 3).map((r) => r.id)).toEqual(["2026-08-26-us"]);
  });
});
