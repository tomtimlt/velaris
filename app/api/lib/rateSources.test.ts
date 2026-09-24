import { describe, expect, it } from "vitest";
import {
  parseBoeCurveSheet,
  parseBoeIadbCsv,
  parseDayMonthYear,
  parseMofJgbCsv,
  parseRbaCsv,
  parseScannerYields,
  parseSdmxCsv,
  parseSnbCsv,
  parseTreasuryYieldXml,
  parseValet,
} from "./rateSources";

// Fixtures are trimmed copies of what each source served on 24 Sep 2026.

describe("parseDayMonthYear", () => {
  it("reads both the RBA and the BoE spelling", () => {
    expect(parseDayMonthYear("23-Sep-2026")).toBe("2026-09-23");
    expect(parseDayMonthYear("03 Aug 2026")).toBe("2026-08-03");
    expect(parseDayMonthYear("Series ID")).toBeNull();
  });
});

const TREASURY_XML = `<?xml version="1.0"?>
<feed xmlns:d="http://schemas.microsoft.com/ado/2007/08/dataservices" xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata">
<entry><content><m:properties>
<d:NEW_DATE m:type="Edm.DateTime">2026-09-11T00:00:00</d:NEW_DATE>
<d:BC_1MONTH m:type="Edm.Double">3.85</d:BC_1MONTH>
<d:BC_6MONTH m:null="true" />
<d:BC_10YEAR m:type="Edm.Double">4.48</d:BC_10YEAR>
</m:properties></content></entry>
<entry><content><m:properties>
<d:NEW_DATE m:type="Edm.DateTime">2026-09-01T00:00:00</d:NEW_DATE>
<d:BC_1MONTH m:type="Edm.Double">3.70</d:BC_1MONTH>
<d:BC_10YEAR m:type="Edm.Double">4.00</d:BC_10YEAR>
</m:properties></content></entry>
</feed>`;

describe("parseTreasuryYieldXml", () => {
  it("keeps every day and skips null tenors", () => {
    const series = parseTreasuryYieldXml(TREASURY_XML);
    expect(series.get("BC_1MONTH")).toEqual([
      { date: "2026-09-11", value: 3.85 },
      { date: "2026-09-01", value: 3.7 },
    ]);
    expect(series.has("BC_6MONTH")).toBe(false);
  });
});

describe("parseSdmxCsv", () => {
  it("groups ECB curve rows by tenor", () => {
    const csv = [
      "KEY,FREQ,REF_AREA,CURRENCY,PROVIDER_FM,INSTRUMENT_FM,PROVIDER_FM_ID,DATA_TYPE_FM,TIME_PERIOD,OBS_VALUE",
      "YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y,B,U2,EUR,4F,G_N_A,SV_C_YM,SR_10Y,2026-09-21,3.4738456172",
      "YC.B.U2.EUR.4F.G_N_A.SV_C_YM.SR_3M,B,U2,EUR,4F,G_N_A,SV_C_YM,SR_3M,2026-09-21,2.41",
    ].join("\n");
    const series = parseSdmxCsv(csv, "DATA_TYPE_FM");
    expect(series.get("SR_10Y")?.[0]).toEqual({ date: "2026-09-21", value: 3.4738456172 });
    expect(series.get("SR_3M")?.[0].value).toBe(2.41);
  });

  it("reads BIS policy rates by area", () => {
    const csv = "FREQ,REF_AREA,TIME_PERIOD,OBS_VALUE\nD,JP,2026-09-22,1\nD,NZ,2026-09-18,2.75\n";
    const series = parseSdmxCsv(csv, "REF_AREA");
    expect(series.get("JP")).toEqual([{ date: "2026-09-22", value: 1 }]);
    expect(series.get("NZ")).toEqual([{ date: "2026-09-18", value: 2.75 }]);
  });
});

describe("parseBoeIadbCsv", () => {
  it("reads Bank Rate by series code", () => {
    const csv = "DATE,IUDBEDR\n03 Aug 2026,3.75\n04 Aug 2026,3.75\n";
    expect(parseBoeIadbCsv(csv).get("IUDBEDR")).toEqual([
      { date: "2026-08-03", value: 3.75 },
      { date: "2026-08-04", value: 3.75 },
    ]);
  });

  it("returns nothing for the database's HTML error page", () => {
    expect(parseBoeIadbCsv("<head><title>Object moved</title></head>").size).toBe(0);
  });
});

describe("parseBoeCurveSheet", () => {
  // Shape of "3. spot, short end": title, labels, maturities, a #VALUE! row, then days.
  const rows = [
    [null, "UK OIS spot curve, short end"],
    ["Maturity"],
    ["months:", 1.0000000400000015, 3.000000120000005, 6.0000002400000092],
    ["years:", 8.3333333333333329e-2, 0.25, 0.49999999999999994],
    [null],
    [46266, 3.7396, 3.8049, 3.9518],
    [46267, 3.7428, 3.8076, 3.9469],
  ];

  it("maps each wanted maturity to a dated series", () => {
    const out = parseBoeCurveSheet(rows, [
      { years: 1 / 12, label: "1M" },
      { years: 0.5, label: "6M" },
    ]);
    expect(out.get("1M")).toEqual([
      { date: "2026-09-01", value: 3.7396 },
      { date: "2026-09-02", value: 3.7428 },
    ]);
    expect(out.get("6M")?.[1].value).toBe(3.9469);
  });

  it("skips maturities the sheet does not carry", () => {
    expect(parseBoeCurveSheet(rows, [{ years: 40, label: "40Y" }]).has("40Y")).toBe(false);
  });
});

describe("parseMofJgbCsv", () => {
  it("reads the JGB curve and treats dashes as missing", () => {
    const csv = [
      "Interest Rate (September 2026),,,(Unit : %)",
      "Date,1Y,2Y,40Y",
      "2026/9/1,1.527,1.802,4.145",
      "1974/9/24,10.327,9.362,-",
      ",,,",
    ].join("\r\n");
    const series = parseMofJgbCsv(csv);
    expect(series.get("1Y")?.[0]).toEqual({ date: "2026-09-01", value: 1.527 });
    expect(series.get("40Y")).toHaveLength(1);
  });
});

describe("parseRbaCsv", () => {
  const csv = [
    "\uFEFFF1 INTEREST RATES AND YIELDS – MONEY MARKET",
    'Title,Cash Rate Target,"EOD 3-month BABs/NCDs, per cent"',
    "Series ID,FIRMMCRTD,FIRMMBAB90D",
    "01-Jul-2026,4.10,4.30",
    "23-Sep-2026,4.35,4.71",
    "24-Sep-2026,",
  ].join("\n");

  it("keys columns by series ID and drops days before `from`", () => {
    const series = parseRbaCsv(csv, "2026-09-01");
    expect(series.get("FIRMMCRTD")).toEqual([{ date: "2026-09-23", value: 4.35 }]);
    expect(series.get("FIRMMBAB90D")).toEqual([{ date: "2026-09-23", value: 4.71 }]);
  });
});

describe("parseValet", () => {
  it("reads every series of a multi-series Valet response", () => {
    const series = parseValet({
      observations: [
        { d: "2026-09-16", V39079: { v: "2.25" }, V80691344: { v: "2.34" } },
        { d: "2026-09-21", V39079: { v: "2.25" }, "BD.CDN.10YR.DQ.YLD": { v: "3.84" } },
      ],
    });
    expect(series.get("V39079")).toHaveLength(2);
    expect(series.get("V80691344")).toEqual([{ date: "2026-09-16", value: 2.34 }]);
    expect(series.get("BD.CDN.10YR.DQ.YLD")?.[0].value).toBe(3.84);
  });
});

describe("parseSnbCsv", () => {
  it("reads both the policy-rate cube and the warehouse curve", () => {
    const policy = [
      '\uFEFF"CubeId";"snbgwdzid"',
      '"PublishingDate";"2026-09-21 10:00"',
      "",
      '"Date";"D0";"Value"',
      '"2026-09-18";"LZ";"0"',
      '"2026-09-18";"SARON";"-0.04"',
      '"2026-09-18";"ZIGBL";',
    ].join("\n");
    expect(parseSnbCsv(policy).get("LZ")).toEqual([{ date: "2026-09-18", value: 0 }]);
    expect(parseSnbCsv(policy).has("ZIGBL")).toBe(false);

    const curve = '"Date";"LAUFZEIT";"ZEITPUNKT";"frequency";"AGGREGATIONSMETHODE";"Value"\n"2026-09-23";"J10M0";"A1100";"P1D_L";"ZZ";"0.575"';
    expect(parseSnbCsv(curve).get("J10M0")).toEqual([{ date: "2026-09-23", value: 0.575 }]);
  });
});

describe("parseScannerYields", () => {
  it("rebuilds week- and month-old levels from the performance columns", () => {
    const series = parseScannerYields([{ s: "TVC:NZ01Y", d: [3, 50, 200] }], "2026-09-24");
    expect(series.get("TVC:NZ01Y")).toEqual([
      { date: "2026-08-25", value: 1 },
      { date: "2026-09-17", value: 2 },
      { date: "2026-09-24", value: 3 },
    ]);
  });

  it("keeps today's close when the history columns are missing", () => {
    const series = parseScannerYields([{ s: "TVC:NZ10Y", d: [5.1, null, null] }], "2026-09-24");
    expect(series.get("TVC:NZ10Y")).toEqual([{ date: "2026-09-24", value: 5.1 }]);
  });
});
