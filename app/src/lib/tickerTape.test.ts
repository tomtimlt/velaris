import { describe, expect, it } from "vitest";
import { ASSETS } from "../../api/lib/assets";
import { TICKER_TAPE, TICKER_TAPE_SYMBOLS } from "./tickerTape";

describe("ticker tape symbols", () => {
  it("only lists instruments that exist in the catalogue", () => {
    const keys = new Set(ASSETS.map(a => a.key));
    for (const item of TICKER_TAPE) {
      expect(keys.has(item.key), `${item.key} is not in ASSETS`).toBe(true);
    }
  });

  it("emits a comma-separated TradingView symbol list", () => {
    expect(TICKER_TAPE_SYMBOLS.startsWith("FOREXCOM:SPXUSD")).toBe(true);
    expect(TICKER_TAPE_SYMBOLS).toContain("FX:EURUSD");
    expect(TICKER_TAPE_SYMBOLS).toContain("BITSTAMP:BTCUSD");
    expect(TICKER_TAPE_SYMBOLS).toContain("CMCMARKETS:GOLD");
    expect(TICKER_TAPE_SYMBOLS.split(",")).toHaveLength(TICKER_TAPE.length);
  });
});
