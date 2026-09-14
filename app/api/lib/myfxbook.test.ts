import { describe, expect, it } from "vitest";
import {
  historyOf,
  indexSymbols,
  longShare,
  mergeHistory,
  myfxSymbolFor,
  parseOutlookApi,
  parseOutlookHtml,
  retailZ,
  type OutlookSymbol,
} from "./myfxbook";

const EURUSD: OutlookSymbol = {
  name: "EURUSD",
  longPct: 40.4,
  shortPct: 59.6,
  longVolume: 5000.33,
  shortVolume: 7376.97,
  longPositions: 16942,
  shortPositions: 23296,
};

describe("myfxSymbolFor", () => {
  it("maps catalogue metals and crypto onto MyFXBook names", () => {
    expect(myfxSymbolFor("GOLD")).toBe("XAUUSD");
    expect(myfxSymbolFor("SILVER")).toBe("XAGUSD");
    expect(myfxSymbolFor("BTC")).toBe("BTCUSD");
    expect(myfxSymbolFor("EURUSD")).toBe("EURUSD");
    expect(myfxSymbolFor("EUR/USD")).toBe("EURUSD");
  });
});

describe("longShare", () => {
  it("prefers lot volume when both legs are present", () => {
    expect(longShare(40, 60, 5000, 7500)).toBeCloseTo(40, 5);
  });

  it("renormalises published percentages that do not sum to 100", () => {
    expect(longShare(44, 55)).toBeCloseTo((44 / 99) * 100, 5);
  });

  it("sits at 50 when nothing is known", () => {
    expect(longShare(0, 0)).toBe(50);
  });
});

describe("indexSymbols", () => {
  it("exposes GOLD as an alias of XAUUSD", () => {
    const gold: OutlookSymbol = { ...EURUSD, name: "XAUUSD", longPct: 72, shortPct: 28 };
    const byKey = indexSymbols([gold]);
    expect(byKey.get("XAUUSD")?.longPct).toBe(72);
    expect(byKey.get("GOLD")?.longPct).toBe(72);
  });
});

describe("parseOutlookApi", () => {
  it("reads long share from volume", () => {
    const symbols = parseOutlookApi({
      error: false,
      symbols: [
        {
          name: "EURUSD",
          shortPercentage: 60,
          longPercentage: 40,
          shortVolume: 7376.97,
          longVolume: 5000.33,
          longPositions: 16942,
          shortPositions: 23296,
        },
      ],
    });
    expect(symbols).toHaveLength(1);
    expect(symbols[0].name).toBe("EURUSD");
    expect(symbols[0].longPct).toBeCloseTo((5000.33 / (5000.33 + 7376.97)) * 100, 5);
    expect(symbols[0].shortPct).toBeCloseTo(100 - symbols[0].longPct, 8);
  });

  it("surfaces the API error message", () => {
    expect(() => parseOutlookApi({ error: true, message: "Invalid session." })).toThrow(/Invalid session/);
  });
});

describe("parseOutlookHtml", () => {
  it("reads the hidden popover table", () => {
    const html = `
      <div id="outlookSymbolPopover1">
        <table>
          <tbody>
            <tr>
              <td rowspan="2">EURUSD</td>
              <td>Short</td>
              <td class="ltr-important">60%</td>
              <td class="ltr-important">7376.97 lots</td>
              <td class="ltr-important">23296</td>
            </tr>
            <tr>
              <td>Long</td>
              <td class="ltr-important">40%</td>
              <td class="ltr-important">5000.33 lots</td>
              <td class="ltr-important">16942</td>
            </tr>
          </tbody>
        </table>
      </div>`;
    const symbols = parseOutlookHtml(html);
    expect(symbols).toHaveLength(1);
    expect(symbols[0].name).toBe("EURUSD");
    expect(symbols[0].longPositions).toBe(16942);
    expect(symbols[0].shortPositions).toBe(23296);
    expect(symbols[0].longPct).toBeCloseTo((5000.33 / (5000.33 + 7376.97)) * 100, 5);
  });

  it("falls back to the short/long progress bars", () => {
    const html = `
      <tr class="outlook-symbol-row" symbolid="3" symbolname="USDJPY">
        <td>USDJPY</td>
        <td align="center">
          <div class="progress">
            <div class="progress-bar progress-bar-danger" style="width: 17%;"></div>
            <div class="progress-bar progress-bar-success" style="width: 83%;"></div>
          </div>
        </td>
      </tr>`;
    const symbols = parseOutlookHtml(html);
    expect(symbols[0]).toMatchObject({ name: "USDJPY", longPct: 83, shortPct: 17 });
  });

  it("rejects a Cloudflare challenge page", () => {
    expect(() => parseOutlookHtml("<p>Sorry, you have been blocked</p>")).toThrow(/Cloudflare/);
  });
});

describe("mergeHistory", () => {
  it("replaces the same UTC day instead of appending", () => {
    const once = mergeHistory({}, [EURUSD], "2026-09-13");
    const twice = mergeHistory(once, [{ ...EURUSD, longPct: 42 }], "2026-09-13");
    expect(twice.EURUSD).toHaveLength(1);
    expect(twice.EURUSD[0].longPct).toBe(42);
  });

  it("caps each series at 180 daily points", () => {
    let hist: Record<string, { date: string; longPct: number }[]> = {};
    for (let i = 0; i < 200; i++) {
      hist = mergeHistory(
        hist,
        [EURUSD],
        `2025-${String(Math.floor(i / 28) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`,
      );
    }
    expect(hist.EURUSD.length).toBe(180);
  });
});

describe("historyOf", () => {
  it("resolves GOLD onto the XAUUSD series", () => {
    const hist = { XAUUSD: [{ date: "2026-09-13", longPct: 71 }] };
    expect(historyOf(hist, "GOLD")[0].longPct).toBe(71);
  });
});

describe("retailZ", () => {
  it("is 0 at 50 and about +1 at 62", () => {
    expect(retailZ(50)).toBe(0);
    expect(retailZ(62)).toBeCloseTo(1, 8);
  });
});
