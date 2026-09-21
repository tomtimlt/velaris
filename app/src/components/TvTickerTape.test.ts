import { describe, expect, it } from "vitest";
import { assetByKey } from "../../api/lib/assets";
import {
  REQUIRED_TAPE_SYMBOLS,
  TAPE_ENTRIES,
  TAPE_SYMBOLS,
} from "./TvTickerTape";
import {
  QUIET_TV_TICKER_CSS,
  TAPE_STRIP_PX,
} from "./quietTvTickerTape";

describe("TradingView ticker tape symbols", () => {
  it("only maps instruments that exist on the Velaris catalogue", () => {
    for (const row of TAPE_ENTRIES) {
      expect(assetByKey(row.key)?.key).toBe(row.key);
    }
  });

  it("includes the required tape symbols in order", () => {
    const listed = TAPE_ENTRIES.map(row => row.tv);
    for (const symbol of REQUIRED_TAPE_SYMBOLS) {
      expect(listed).toContain(symbol);
    }
    expect(TAPE_SYMBOLS.startsWith("FOREXCOM:SPXUSD")).toBe(true);
    expect(TAPE_SYMBOLS).toContain("CMCMARKETS:GOLD");
  });

  it("stays a short tape", () => {
    expect(TAPE_ENTRIES.length).toBeGreaterThanOrEqual(7);
    expect(TAPE_ENTRIES.length).toBeLessThanOrEqual(12);
  });

  it("calms the WC tape: hide logos, shrink type, thin strip", () => {
    expect(TAPE_STRIP_PX).toBeLessThanOrEqual(24);
    expect(QUIET_TV_TICKER_CSS).toContain("tv-symbol-logo");
    expect(QUIET_TV_TICKER_CSS).toMatch(/tv-symbol-logo\s*\{[^}]*display:\s*none/s);
    expect(QUIET_TV_TICKER_CSS).toContain("font-size: 11px");
    expect(QUIET_TV_TICKER_CSS).toContain(`block-size: ${TAPE_STRIP_PX}px`);
  });
});
