import { describe, expect, it } from "vitest";
import { pipSizeOf, positionSize, quoteToAccountRate } from "./sizing";

describe("pipSizeOf", () => {
  it("uses 0.01 for yen pairs and 0.0001 otherwise", () => {
    expect(pipSizeOf("EURUSD")).toBe(0.0001);
    expect(pipSizeOf("USDJPY")).toBe(0.01);
    expect(pipSizeOf("XAUUSD")).toBe(0.1);
  });
});

describe("quoteToAccountRate", () => {
  it("is 1 when the quote is the account currency", () => {
    expect(quoteToAccountRate("EURUSD", "USD", 1.1, {})).toBe(1);
  });

  it("inverts the pair when the account is the base", () => {
    expect(quoteToAccountRate("EURUSD", "EUR", 1.1, {})).toBeCloseTo(1 / 1.1);
  });
});

describe("positionSize", () => {
  it("matches the standard EURUSD 1% / 50 pip example", () => {
    // $10,000, 1% risk, 50 pips, EURUSD ≈ $10 / pip / lot → 0.20 lots.
    const out = positionSize({
      equity: 10_000,
      riskPct: 0.01,
      stopPips: 50,
      price: 1.1,
      pair: "EURUSD",
    });
    expect(out.moneyRisk).toBe(100);
    expect(out.pipValue).toBeCloseTo(10);
    expect(out.lots).toBeCloseTo(0.2);
    expect(out.units).toBeCloseTo(20_000);
  });
});
