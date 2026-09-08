import { describe, expect, it } from "vitest";
import { allTags, isMarketRelevant, tagsFor } from "./assetTags";

const ids = (title: string) => tagsFor(title).map((t) => t.id);

describe("tagsFor", () => {
  it("tags the indices a headline names", () => {
    expect(ids("Nvidia beats Q2 estimates but stock falls 3.5%")).toEqual([]);
    expect(ids("Nasdaq and S&P 500 slide before the open")).toEqual(["NDX", "SPX"]);
  });

  it("does not fire Dow on the word down", () => {
    // The single most likely false positive in a market feed.
    expect(ids("Stocks are down sharply")).toEqual([]);
    expect(ids("Dow Jones closes higher")).toEqual(["DJI"]);
  });

  it("treats plain oil as crude", () => {
    expect(ids("Oil prices moderate on Hormuz deal hopes")).toEqual(["WTI"]);
    expect(ids("Brent slips as OPEC signals more supply")).toEqual(["WTI"]);
  });

  it("does not fire oil inside another word", () => {
    expect(ids("Boiler orders rebound in Germany")).toEqual([]);
  });

  it("reads a central bank as its currency", () => {
    expect(ids("Bank of Korea rate decision and RBA bulletin in focus")).toEqual(["AUD"]);
    expect(ids("Fed holds rates steady")).toEqual(["USD"]);
    expect(ids("ECB's Schnabel speaks")).toEqual(["EUR"]);
  });

  it("tags both legs of a named pair", () => {
    expect(ids("EUR/USD slides below 1.05")).toEqual(["USD", "EUR"]);
  });

  it("ignores a pair whose legs are not currencies", () => {
    expect(ids("The AI/ML market expands")).toEqual([]);
  });

  it("tags gold and crypto", () => {
    expect(ids("Gold hits a record as Bitcoin stalls")).toEqual(["GOLD", "BTC"]);
  });

  it("returns nothing for a headline naming no market", () => {
    expect(ids("Gates warns AI job losses could cause turbulence")).toEqual([]);
  });

  it("caps how many chips one headline can carry", () => {
    const many = "Fed, ECB, BOJ, BOE and RBA all meet as gold, oil and Bitcoin swing";
    expect(tagsFor(many)).toHaveLength(4);
  });

  it("is case-insensitive", () => {
    expect(ids("NASDAQ rallies")).toEqual(["NDX"]);
  });
});

describe("allTags", () => {
  it("lists every tag the feed can emit, without duplicates", () => {
    const all = allTags();
    expect(all.length).toBeGreaterThan(15);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
  });
});

describe("isMarketRelevant", () => {
  it("drops first-person advice columns", () => {
    const columns = [
      "Am I too old for Roth conversions? I'm 84 and my wife is 77.",
      "I just had my first baby and don't want to go back to work. Is quitting wise?",
      "'There is considerable tension': My grandmother, 99, wants to cut my mother out",
      "Should I sell my house before retiring?",
      "My 30-year-old son refuses to move out",
    ];
    for (const c of columns) expect(isMarketRelevant(c)).toBe(false);
  });

  it("keeps market news, including headlines that quote someone", () => {
    const news = [
      "Nvidia beats Q2 estimates but stock falls 3.5%",
      "Oil prices moderate on Hormuz deal hopes",
      "Gates warns AI job losses could cause economic turbulence",
      "Powell: 'I do not see a recession in the data'",
      "Meta dodges 'Big Tobacco' nightmare with $18 billion settlement",
      "Salesforce stock jumps 12% on AI growth",
    ];
    for (const n of news) expect(isMarketRelevant(n)).toBe(true);
  });
});
