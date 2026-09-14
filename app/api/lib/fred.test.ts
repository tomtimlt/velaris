import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dbnomicsPeriodToIso,
  fetchFredSeries,
  hasMacroFallback,
  parseBlsFlatFile,
  parseBlsObservations,
  parseCsvLine,
  parseDbnomicsSeries,
  parseEcbCsvData,
  parseEurostatJsonStat,
  parseNyFedEffr,
  parseOnsCsv,
  parseOnsDate,
  parseOnsTimeseries,
  parseTreasuryTenorHistory,
  transformSeries,
  type SeriesPoint,
} from "./fred";

/** Twelve monthly observations for `year`, each equal to `base`. */
function monthlyYear(year: number, base: number): SeriesPoint[] {
  return Array.from({ length: 12 }, (_, m) => ({
    date: `${year}-${String(m + 1).padStart(2, "0")}-01`,
    value: base,
  }));
}

describe("transformSeries", () => {
  it("leaves level series untouched", () => {
    const points = monthlyYear(2025, 100);
    expect(transformSeries(points, "level")).toBe(points);
    expect(transformSeries(points, undefined)).toBe(points);
  });

  it("computes year-on-year change by matching dates", () => {
    const points = [...monthlyYear(2024, 100), ...monthlyYear(2025, 110)];
    const yoy = transformSeries(points, "yoy");
    // Only the second year has a counterpart twelve months back.
    expect(yoy).toHaveLength(12);
    expect(yoy[0].date).toBe("2025-01-01");
    expect(yoy[0].value).toBeCloseTo(10);
  });

  it("keeps later months aligned when an observation is missing", () => {
    // October 2025 is absent, as with the suspended CPI release.
    const base = monthlyYear(2024, 100);
    const current = monthlyYear(2025, 110).filter((p) => !p.date.startsWith("2025-10"));
    const yoy = transformSeries([...base, ...current], "yoy");

    expect(yoy.some((p) => p.date.startsWith("2025-10"))).toBe(false);
    // November still compares against November, not against October.
    const nov = yoy.find((p) => p.date === "2025-11-01");
    expect(nov?.value).toBeCloseTo(10);
  });

  it("drops points whose year-ago base is zero", () => {
    const points = [
      { date: "2024-01-01", value: 0 },
      { date: "2025-01-01", value: 5 },
    ];
    expect(transformSeries(points, "yoy")).toHaveLength(0);
  });

  it("computes month-on-month change", () => {
    const points = [
      { date: "2025-01-01", value: 100 },
      { date: "2025-02-01", value: 105 },
    ];
    const mom = transformSeries(points, "mom");
    expect(mom).toHaveLength(1);
    expect(mom[0].value).toBeCloseTo(5);
  });

  it("computes absolute differences for level counts", () => {
    const points = [
      { date: "2025-01-01", value: 1000 },
      { date: "2025-02-01", value: 1150 },
    ];
    const diff = transformSeries(points, "diff");
    expect(diff).toEqual([{ date: "2025-02-01", value: 150 }]);
  });
});

describe("parseBlsObservations", () => {
  it("maps monthly periods onto the first of the month and sorts oldest first", () => {
    const points = parseBlsObservations([
      { year: "2026", period: "M08", value: "4.1" },
      { year: "2026", period: "M07", value: "4.1" },
      { year: "2026", period: "M06", value: "-" },
    ]);
    expect(points).toEqual([
      { date: "2026-07-01", value: 4.1 },
      { date: "2026-08-01", value: 4.1 },
    ]);
  });

  it("accepts quarterly and annual periods", () => {
    expect(parseBlsObservations([{ year: "2025", period: "Q02", value: "2.5" }])).toEqual([
      { date: "2025-04-01", value: 2.5 },
    ]);
    expect(parseBlsObservations([{ year: "2024", period: "A01", value: "100" }])).toEqual([
      { date: "2024-01-01", value: 100 },
    ]);
  });
});

describe("dbnomicsPeriodToIso", () => {
  it("normalises monthly, quarterly, annual and weekly periods", () => {
    expect(dbnomicsPeriodToIso("2024-08")).toBe("2024-08-01");
    expect(dbnomicsPeriodToIso("2024-Q2")).toBe("2024-04-01");
    expect(dbnomicsPeriodToIso("2024")).toBe("2024-01-01");
    expect(dbnomicsPeriodToIso("2024-01-15")).toBe("2024-01-15");
    expect(dbnomicsPeriodToIso("2026-W01")).toBe("2025-12-29");
  });
});

describe("parseDbnomicsSeries", () => {
  it("prefers period_start_day and drops non-numeric values", () => {
    const points = parseDbnomicsSeries(
      {
        series: {
          docs: [
            {
              period: ["2024-01", "2024-02"],
              period_start_day: ["2024-01-01", "2024-02-01"],
              value: [3.7, "NA"],
            },
          ],
        },
      },
      "BLS/ln/LNS14000000",
    );
    expect(points).toEqual([{ date: "2024-01-01", value: 3.7 }]);
  });
});

describe("parseEurostatJsonStat", () => {
  it("reads the time dimension against a sparse value map", () => {
    const points = parseEurostatJsonStat(
      {
        dimension: { time: { category: { index: { "2024-01": 0, "2024-02": 1 } } } },
        value: { "0": 120.4, "1": 121.1 },
      },
      "prc_hicp_midx",
    );
    expect(points).toEqual([
      { date: "2024-01-01", value: 120.4 },
      { date: "2024-02-01", value: 121.1 },
    ]);
  });
});

describe("parseOnsTimeseries", () => {
  it("prefers monthly rows and understands ONS month labels", () => {
    expect(parseOnsDate("2024 JAN")).toBe("2024-01-01");
    expect(parseOnsDate("2024 Q3")).toBe("2024-07-01");
    const points = parseOnsTimeseries(
      {
        years: [{ date: "2024", value: "100" }],
        months: [
          { date: "2024 FEB", value: "102.2" },
          { date: "2024 JAN", value: "101.1" },
        ],
      },
      "d7bt",
    );
    expect(points).toEqual([
      { date: "2024-01-01", value: 101.1 },
      { date: "2024-02-01", value: 102.2 },
    ]);
  });
});

describe("parseCsvLine", () => {
  it("keeps commas inside quoted fields", () => {
    expect(parseCsvLine('a,"b,c",d')).toEqual(["a", "b,c", "d"]);
  });
});

describe("parseOnsCsv", () => {
  it("prefers monthly rows over annual totals", () => {
    const months = [
      "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
      "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
    ];
    const csv = [
      `"Title","CPI"`,
      `"1988","49.6"`,
      ...months.map((m, i) => `"2024 ${m}","${100 + i}"`),
    ].join("\n");
    const points = parseOnsCsv(csv, "d7bt");
    expect(points).toHaveLength(12);
    expect(points[0]).toEqual({ date: "2024-01-01", value: 100 });
    expect(points[11]).toEqual({ date: "2024-12-01", value: 111 });
    expect(points.some((p) => p.date === "1988-01-01")).toBe(false);
  });
});

describe("parseBlsFlatFile", () => {
  it("extracts one series from a space-delimited BLS file", () => {
    const text = `series_id        year period       value
CUSR0000SA0      2026 M07           320.5
CUSR0000SA0      2026 M08           321.1
WPU00000000      2026 M08           250.0
`;
    expect(parseBlsFlatFile(text, "CUSR0000SA0")).toEqual([
      { date: "2026-07-01", value: 320.5 },
      { date: "2026-08-01", value: 321.1 },
    ]);
  });
});

describe("parseEcbCsvData", () => {
  it("picks TIME_PERIOD and OBS_VALUE", () => {
    const csv = `KEY,TIME_PERIOD,OBS_VALUE\nFM.B,2024-01-01,4.00\nFM.B,2024-06-12,3.75\n`;
    expect(parseEcbCsvData(csv, "DFR")).toEqual([
      { date: "2024-01-01", value: 4 },
      { date: "2024-06-12", value: 3.75 },
    ]);
  });

  it("does not shift OBS_VALUE when a later field contains commas", () => {
    const csv = `KEY,TIME_PERIOD,OBS_VALUE,TITLE
LFSI,2026-05,6.3,"Unemployment rate, age 15 to 74, total"
`;
    expect(parseEcbCsvData(csv, "LFSI")).toEqual([{ date: "2026-05-01", value: 6.3 }]);
  });
});

describe("hasMacroFallback", () => {
  it("covers every Macro Stats overview series except US Core PCE and retail", () => {
    const required = [
      "PAYEMS",
      "CPIAUCSL",
      "UNRATE",
      "DGS10",
      "CP0000EZ19M086NEST",
      "LRHUTTTTEZM156S",
      "CLVMNACSCAB1GQEA19",
      "ECBDFR",
      "GBRCPIALLMINMEI",
      "LRHUTTTTGBM156S",
      "NGDPRSAXDCGBQ",
      "JPNCPIALLMINMEI",
      "LRHUTTTTJPM156S",
    ];
    for (const id of required) expect(hasMacroFallback(id), id).toBe(true);
    expect(hasMacroFallback("PCEPILFE")).toBe(false);
    expect(hasMacroFallback("RSAFS")).toBe(false);
  });
});

describe("parseNyFedEffr", () => {
  it("keeps dated effective rates", () => {
    expect(
      parseNyFedEffr({
        refRates: [
          { effectiveDate: "2026-09-11", percentRate: 4.33 },
          { effectiveDate: "2026-09-10", percentRate: 4.31 },
        ],
      }),
    ).toEqual([
      { date: "2026-09-10", value: 4.31 },
      { date: "2026-09-11", value: 4.33 },
    ]);
  });
});

describe("parseTreasuryTenorHistory", () => {
  it("extracts every dated observation for one tenor", () => {
    const xml = `<?xml version="1.0"?>
<feed xmlns:d="http://schemas.microsoft.com/ado/2007/08/dataservices" xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata">
<entry><content><m:properties>
<d:NEW_DATE m:type="Edm.DateTime">2026-09-01T00:00:00</d:NEW_DATE>
<d:BC_10YEAR m:type="Edm.Double">4.00</d:BC_10YEAR>
</m:properties></content></entry>
<entry><content><m:properties>
<d:NEW_DATE m:type="Edm.DateTime">2026-09-11T00:00:00</d:NEW_DATE>
<d:BC_10YEAR m:type="Edm.Double">4.48</d:BC_10YEAR>
</m:properties></content></entry>
</feed>`;
    expect(parseTreasuryTenorHistory(xml, "BC_10YEAR")).toEqual([
      { date: "2026-09-01", value: 4 },
      { date: "2026-09-11", value: 4.48 },
    ]);
  });
});

describe("fetchFredSeries", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.VERCEL;
  });

  it("uses DBnomics before FRED when running on Vercel", async () => {
    process.env.VERCEL = "1";
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0]) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("db.nomics.world")) {
        return new Response(
          JSON.stringify({
            series: { docs: [{ period_start_day: ["2024-01-01"], value: [4.1] }] },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("blocked", { status: 403 });
    });

    await expect(fetchFredSeries("UNRATE")).resolves.toEqual([{ date: "2024-01-01", value: 4.1 }]);
    expect(urls[0]).toContain("db.nomics.world");
    expect(urls.some((url) => url.includes("fred.stlouisfed.org"))).toBe(false);
  });

  it("falls back to the BLS API when DBnomics fails on Vercel", async () => {
    process.env.VERCEL = "1";
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0]) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("api.bls.gov")) {
        return new Response(
          JSON.stringify({
            status: "REQUEST_SUCCEEDED",
            Results: { series: [{ data: [{ year: "2026", period: "M08", value: "4.1" }] }] },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("no", { status: 403 });
    });

    await expect(fetchFredSeries("UNRATE")).resolves.toEqual([{ date: "2026-08-01", value: 4.1 }]);
    expect(urls[0]).toContain("db.nomics.world");
    expect(urls.some((url) => url.includes("api.bls.gov"))).toBe(true);
    expect(urls.some((url) => url.includes("fred.stlouisfed.org"))).toBe(false);
  });

  it("uses ECB before FRED for euro-area unemployment on Vercel", async () => {
    process.env.VERCEL = "1";
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0]) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("data-api.ecb.europa.eu")) {
        return new Response("KEY,TIME_PERIOD,OBS_VALUE\nX,2026-06,6.4\n", { status: 200 });
      }
      return new Response("no", { status: 403 });
    });

    await expect(fetchFredSeries("LRHUTTTTEZM156S")).resolves.toEqual([
      { date: "2026-06-01", value: 6.4 },
    ]);
    expect(urls[0]).toContain("data-api.ecb.europa.eu");
    expect(urls.some((url) => url.includes("fred.stlouisfed.org"))).toBe(false);
  });

  it("tries FRED first when not hosted on Vercel", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0]) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("fred.stlouisfed.org")) {
        return new Response("observation_date,UNRATE\n2024-01-01,4.0\n", { status: 200 });
      }
      return new Response("no", { status: 500 });
    });

    await expect(fetchFredSeries("UNRATE")).resolves.toEqual([{ date: "2024-01-01", value: 4 }]);
    expect(urls[0]).toContain("fred.stlouisfed.org");
  });
});
