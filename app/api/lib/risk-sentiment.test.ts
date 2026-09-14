import { describe, expect, it } from "vitest";
import { parseCnnFearGreed, ratingFromScore } from "./risk-sentiment";

describe("ratingFromScore", () => {
  it("uses CNN's five-zone cutoffs", () => {
    expect(ratingFromScore(0)).toBe("extreme fear");
    expect(ratingFromScore(24)).toBe("extreme fear");
    expect(ratingFromScore(25)).toBe("fear");
    expect(ratingFromScore(44)).toBe("fear");
    expect(ratingFromScore(45)).toBe("neutral");
    expect(ratingFromScore(55)).toBe("neutral");
    expect(ratingFromScore(56)).toBe("greed");
    expect(ratingFromScore(75)).toBe("greed");
    expect(ratingFromScore(76)).toBe("extreme greed");
    expect(ratingFromScore(100)).toBe("extreme greed");
  });
});

describe("parseCnnFearGreed", () => {
  const payload = {
    fear_and_greed: { score: 33.34, rating: "fear" },
    fear_and_greed_historical: {
      data: [
        { x: Date.parse("2026-08-12T00:00:00Z"), y: 60.4, rating: "greed" },
        { x: Date.parse("2026-09-11T00:00:00Z"), y: 33.34, rating: "fear" },
        { x: Date.parse("2026-08-13T00:00:00Z"), y: 58.1, rating: "greed" },
      ],
    },
    market_momentum_sp500: { score: 28.8, rating: "fear" },
    stock_price_strength: { score: 5, rating: "extreme fear" },
    stock_price_breadth: { score: 12.6, rating: "extreme fear" },
    put_call_options: { score: 38.4, rating: "fear" },
    junk_bond_demand: { score: 68, rating: "greed" },
    market_volatility_vix: { score: 50, rating: "neutral" },
    safe_haven_demand: { score: 30.6, rating: "fear" },
  };

  it("rounds the headline score and keeps CNN's rating", () => {
    const r = parseCnnFearGreed(payload);
    expect(r.score).toBe(33);
    expect(r.rating).toBe("fear");
  });

  it("maps the seven CNN indicators in page order", () => {
    const r = parseCnnFearGreed(payload);
    expect(r.components.map((c) => c.name)).toEqual([
      "Market momentum",
      "Stock price strength",
      "Stock price breadth",
      "Put and call options",
      "Junk bond demand",
      "Market volatility",
      "Safe haven demand",
    ]);
    expect(r.components[0]).toEqual({ name: "Market momentum", score: 29, detail: "fear" });
    expect(r.components[1].score).toBe(5);
    expect(r.components[4].detail).toBe("greed");
  });

  it("sorts history and keeps the last 30 daily prints", () => {
    const data = Array.from({ length: 40 }, (_, i) => ({
      x: Date.parse("2026-01-01T00:00:00Z") + i * 86400_000,
      y: i,
    }));
    const r = parseCnnFearGreed({
      ...payload,
      fear_and_greed_historical: { data: [...data].reverse() },
    });
    expect(r.spark).toHaveLength(30);
    expect(r.spark[0]).toEqual({ date: "2026-01-11", value: 10 });
    expect(r.spark[29]).toEqual({ date: "2026-02-09", value: 39 });
  });

  it("keeps the latest print when two points share a date", () => {
    const r = parseCnnFearGreed({
      ...payload,
      fear_and_greed_historical: {
        data: [
          { x: Date.parse("2026-09-11T00:00:00Z"), y: 32 },
          { x: Date.parse("2026-09-11T23:59:00Z"), y: 33.3 },
        ],
      },
    });
    expect(r.spark).toEqual([{ date: "2026-09-11", value: 33 }]);
  });

  it("throws when the headline score is missing", () => {
    expect(() => parseCnnFearGreed({})).toThrow(/missing score/);
  });
});
