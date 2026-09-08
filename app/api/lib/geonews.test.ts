import { describe, expect, it } from "vitest";
import { importanceOf, projectGeoNews } from "./geonews";
import type { FeedItem } from "./rss";

describe("importanceOf", () => {
  it("ranks critical / high / medium from keywords", () => {
    expect(importanceOf("Israel issues evacuation order for Gaza", false)).toBe("critical");
    expect(importanceOf("Fed holds rates after CPI", false)).toBe("high");
    expect(importanceOf("Oil prices moderate on Hormuz deal hopes", false)).toBe("medium");
    expect(importanceOf("Retailers report a quiet Tuesday", false)).toBe("info");
  });

  it("floors urgent headlines at high", () => {
    expect(importanceOf("Something bland happened", true)).toBe("high");
  });
});

describe("projectGeoNews", () => {
  const now = new Date().toISOString();
  const item = (title: string): FeedItem => ({
    title,
    url: "https://example",
    ts: now,
    source: "CNBC",
    urgent: false,
  });

  it("puts the first country on the point and the rest on the arc", () => {
    const news = projectGeoNews(
      [item("US public support for Iran war falls as Trump approval slides")],
      24,
      ["critical", "high", "medium", "low", "info"],
    );
    expect(news.points.map((p) => p.iso2)).toContain("US");
    expect(news.points.map((p) => p.iso2)).toContain("IR");
    expect(news.arcs.some((a) => a.from === "US" && a.to === "IR")).toBe(true);
    expect(news.arcs[0]?.count).toBe(1);
  });

  it("aggregates several headlines on the same couple", () => {
    const news = projectGeoNews(
      [
        item("US tightens Iran sanctions"),
        item("US vows economic war against Iran"),
      ],
      24,
      ["critical", "high", "medium", "low", "info"],
    );
    const arc = news.arcs.find((a) => a.from === "US" && a.to === "IR");
    expect(arc?.count).toBe(2);
  });

  it("drops headlines outside the window", () => {
    const old: FeedItem = {
      title: "Iran attack reported",
      url: "#",
      ts: new Date(Date.now() - 48 * 3600_000).toISOString(),
      source: "CNBC",
      urgent: false,
    };
    const news = projectGeoNews([old], 24, ["critical", "high", "medium", "low", "info"]);
    expect(news.articles).toHaveLength(0);
  });
});
