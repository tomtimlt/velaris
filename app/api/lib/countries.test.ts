import { describe, expect, it } from "vitest";
import { countriesIn, countryByIso2, countryByIso3 } from "./countries";

const ids = (title: string) => countriesIn(title).map((c) => c.iso2);

describe("countriesIn", () => {
  it("detects a country by name and gentilé", () => {
    expect(ids("Iranian drones strike a tanker")).toEqual(["IR"]);
    expect(ids("Beijing keeps the yuan stable")).toEqual(["CN"]);
  });

  it("origin is the leftmost country, mentions follow", () => {
    expect(ids("US public support for Iran war falls")).toEqual(["US", "IR"]);
    expect(ids("Israel issues evacuation order for part of Gaza City")).toEqual(["IL", "PS"]);
  });

  it("prefers compound names over their suffix", () => {
    expect(ids("Papua New Guinea quake hits the highlands")).toEqual(["PG"]);
    expect(ids("South Sudan ceasefire talks stall")).toEqual(["SS"]);
    expect(ids("North Korea fires a ballistic missile")).toEqual(["KP"]);
  });

  it("does not tag the US state of Georgia", () => {
    expect(ids("Georgia voters head to the polls in Atlanta")).toEqual([]);
    expect(ids("Tbilisi protests continue in Georgia")).toEqual(["GE"]);
  });

  it("does not fire Chad on a first name", () => {
    expect(ids("Chad Smith named Fed governor")).toEqual(["US"]);
    expect(ids("Chadian rebels near N'Djamena")).toEqual(["TD"]);
  });

  it("does not treat Nigeria as Niger", () => {
    expect(ids("Nigeria oil output recovers")).toEqual(["NG"]);
    expect(ids("Niamey junta talks falter")).toEqual(["NE"]);
  });

  it("reads Fed as the United States", () => {
    expect(ids("Fed holds rates steady")).toEqual(["US"]);
  });

  it("pins chokepoint headlines on the nearest country", () => {
    expect(ids("Tanker traffic through Hormuz slows")).toEqual(["IR"]);
    expect(ids("Houthi drones hit a ship near Bab el-Mandeb")).toEqual(["YE"]);
  });
});

describe("country lookup", () => {
  it("resolves ISO2 and ISO3", () => {
    expect(countryByIso2("fr")?.name).toBe("France");
    expect(countryByIso3("USA")?.iso2).toBe("US");
    expect(countryByIso2("XX")).toBeUndefined();
  });
});
