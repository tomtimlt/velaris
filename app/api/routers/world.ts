/**
 * Macro World — per-country regime notes joined with live rate and inflation
 * data, grouped into geographic zones.
 *
 * The narrative fields are editorial (same pattern as api/lib/editorial.ts);
 * the numbers beside them come from FRED so the panel is not purely static.
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { cached, cacheKey } from "../lib/http";
import { fetchFredSeries, transformSeries } from "../lib/fred";
import {
  fetchWorldBankLatest,
  WB_COUNTRIES,
  WB_INFLATION,
  WB_UNEMPLOYMENT,
} from "../lib/worldbank";

const MIN = 60_000;

const RegionInput = z.object({ region: z.string().default("US") });

export type RegionNote = {
  code: string;
  name: string;
  headline: string;
  regime: string;
  drivers: string;
  divergence: string;
  risks: string;
  /** FRED series for the live figures. Empty string means none is published. */
  policySeries: string;
  cpiSeries: string;
  unemploymentSeries: string;
};

export const REGIONS: RegionNote[] = [
  {
    code: "US",
    name: "United States",
    headline: "Resilient growth with a hawkish policy bias",
    regime: "Above-trend growth with sticky services inflation; the policy rate is held while the committee waits for confirmation the last mile is done.",
    drivers: "AI capital expenditure, oil pass-through into headline prices, gradual labour-market softening.",
    divergence: "Outperforming the euro area and the UK on both activity data and the expected policy path.",
    risks: "A payrolls disappointment that forces a faster easing cycle; tariff-driven goods inflation.",
    policySeries: "DFEDTARU",
    cpiSeries: "CPIAUCSL",
    unemploymentSeries: "UNRATE",
  },
  {
    code: "CA",
    name: "Canada",
    headline: "Rate-sensitive economy easing first",
    regime: "High household leverage transmits policy quickly, so growth cooled early and inflation followed.",
    drivers: "Mortgage renewals, crude prices, United States demand.",
    divergence: "Ahead of the Fed in the easing cycle, which weighs on the currency.",
    risks: "An oil slump hitting terms of trade; a housing correction.",
    policySeries: "IRSTCI01CAM156N",
    cpiSeries: "CANCPIALLMINMEI",
    unemploymentSeries: "LRHUTTTTCAM156S",
  },
  {
    code: "EU",
    name: "Euro Area",
    headline: "Disinflation achieved, growth still the binding constraint",
    regime: "Inflation is back at target and the easing cycle has largely run its course, but activity remains flat — the constraint is demand rather than prices.",
    drivers: "German industrial weakness, defence and infrastructure spending, energy costs relative to the United States.",
    divergence: "A policy rate well below the Fed's, which caps the euro against the dollar even as the growth gap narrows.",
    risks: "Tariffs on European exports; a renewed energy shock; peripheral spreads widening on fiscal slippage.",
    policySeries: "ECBDFR",
    cpiSeries: "CP0000EZ19M086NEST",
    unemploymentSeries: "LRHUTTTTEZM156S",
  },
  {
    code: "FR",
    name: "France",
    headline: "Fiscal strain weighs on a slow-growing core economy",
    regime: "Growth trails the euro-area average as fiscal consolidation drags on domestic demand; the ECB sets the rate, leaving Paris to manage the adjustment through spending discipline alone.",
    drivers: "Budget deficit reduction targets, political fragmentation over fiscal bills, energy costs relative to peers.",
    divergence: "Underperforming Germany and the broader euro area on growth, while carrying a wider fiscal deficit.",
    risks: "A blocked budget vote reigniting bond-spread pressure; a confidence shock from political instability.",
    policySeries: "ECBDFR",
    cpiSeries: "CP0000FRM086NEST",
    unemploymentSeries: "LRHUTTTTFRM156S",
  },
  {
    code: "UK",
    name: "United Kingdom",
    headline: "Services inflation keeps policy restrictive",
    regime: "Activity is subdued while wage growth and services prices stay firmer than the committee would like.",
    drivers: "Wage settlements, housing transmission of past rate rises, fiscal stance.",
    divergence: "Cutting later than the euro area but earlier than the United States.",
    risks: "Sterling weakness reimporting inflation; a sharper labour-market downturn.",
    policySeries: "IUDSOIA",
    cpiSeries: "GBRCPIALLMINMEI",
    unemploymentSeries: "LRHUTTTTGBM156S",
  },
  {
    code: "CH",
    name: "Switzerland",
    headline: "Low inflation and a persistent haven bid",
    regime: "Inflation sits at the bottom of the developed range, so policy can stay loose while the franc does the tightening.",
    drivers: "Franc strength, euro-area spillovers, imported goods prices.",
    divergence: "The lowest policy rate in the G10, making the franc a preferred funding currency until risk turns.",
    risks: "Excess franc appreciation during a geopolitical shock.",
    policySeries: "IRSTCI01CHM156N",
    cpiSeries: "CHECPIALLMINMEI",
    unemploymentSeries: "LRHUTTTTCHM156S",
  },
  {
    code: "JP",
    name: "Japan",
    headline: "Normalising policy from an extreme starting point",
    regime: "Inflation is finally sustained near target, letting the bank step away from decades of extraordinary accommodation.",
    drivers: "Shunto wage rounds, imported energy costs, the level of the yen itself.",
    divergence: "The only major bank tightening, which makes carry unwinds the key cross-asset risk.",
    risks: "A disorderly yen move; a global risk-off shock reversing the normalisation.",
    policySeries: "IRSTCI01JPM156N",
    cpiSeries: "JPNCPIALLMINMEI",
    unemploymentSeries: "LRHUTTTTJPM156S",
  },
  {
    code: "CN",
    name: "China",
    headline: "Managed easing against a soft property-led slowdown",
    regime: "Authorities lean on targeted stimulus and a controlled currency to offset weak property investment and soft private demand, keeping policy accommodative without a sharp rate-cut cycle.",
    drivers: "Property-sector deleveraging, export demand from developed markets, local-government debt restructuring.",
    divergence: "The only major economy easing into disinflation rather than fighting sticky prices.",
    risks: "A deeper property correction spilling into bank balance sheets; a sharper-than-expected export slowdown from tariffs.",
    // No FRED series publishes a current Chinese unemployment rate; CPI is
    // included even though it is expected stale (see `latest`) so the World
    // Bank annual fallback below has a primary reading to compare dates against.
    policySeries: "IR3TIB01CNM156N",
    cpiSeries: "CHNCPIALLMINMEI",
    unemploymentSeries: "",
  },
  {
    code: "AU",
    name: "Australia",
    headline: "China-linked terms of trade against a tight labour market",
    regime: "Commodity exports carry growth while a tight labour market keeps services inflation firm, so the bank eases later and more shallowly than its peers.",
    drivers: "Iron ore and coal prices, Chinese construction demand, household mortgage resets.",
    divergence: "The slowest easing cycle in the commodity bloc, which supports the currency against the New Zealand dollar.",
    risks: "A deeper Chinese property slump hitting export volumes; a housing correction as fixed-rate mortgages reprice.",
    policySeries: "IRSTCI01AUM156N",
    // Quarterly and published with a long lag, so the World Bank annual
    // series usually supplies the figure actually shown.
    cpiSeries: "AUSCPIALLQINMEI",
    unemploymentSeries: "LRHUTTTTAUM156S",
  },
  {
    code: "NZ",
    name: "New Zealand",
    headline: "Deep easing cycle after a demand-led recession",
    regime: "The bank tightened hard, got a recession before it got disinflation, and has since cut further than any other developed market.",
    drivers: "Dairy export prices, migration-driven swings in population growth, fast mortgage repricing.",
    divergence: "Well ahead of Australia in the easing cycle, which is the core of the cross.",
    risks: "A dairy price slump hitting the terms of trade; a recovery that stalls before the output gap closes.",
    // FRED's OECD call-money series for New Zealand stopped updating in 2024;
    // the three-month interbank rate still tracks the cash rate closely and is
    // current, the same substitution already made for China.
    policySeries: "IR3TIB01NZM156N",
    cpiSeries: "NZLCPIALLQINMEI",
    unemploymentSeries: "LRHUTTTTNZQ156S",
  },
];

/** An observation older than this is shown as out of date rather than current. */
const STALE_AFTER_DAYS = 150;

/**
 * Latest observation, flagged when the release is old.
 *
 * Several FRED series sourced from the OECD stopped updating years ago, and a
 * few countries (mainland China) publish no FRED series at all for some
 * indicators. Rather than present a stale or missing print as today's
 * reading, the age is reported so the client can mark it, and an empty
 * `series` short-circuits straight to the World Bank fallback.
 */
async function latest(series: string, transform?: "yoy") {
  if (!series) return null;
  try {
    const raw = await fetchFredSeries(series);
    const out = transform ? transformSeries(raw, transform) : raw;
    const last = out[out.length - 1];
    if (!last) return null;
    const ageDays = Math.round((Date.now() - Date.parse(last.date)) / 86400_000);
    return { value: last.value, date: last.date, outdated: ageDays > STALE_AFTER_DAYS };
  } catch {
    return null;
  }
}

type Stat = { value: number; date: string; outdated: boolean; annual?: boolean } | null;

/**
 * Falls back to the World Bank's annual series when the monthly one has gone
 * stale, so a region shows last year's real figure rather than a 2021 print
 * or nothing at all.
 */
async function withAnnualFallback(primary: Stat, code: string, indicator: string): Promise<Stat> {
  if (primary && !primary.outdated) return primary;
  const country = WB_COUNTRIES[code];
  if (!country) return primary;

  const wb = await fetchWorldBankLatest(country, indicator);
  if (!wb) return primary;
  if (primary && primary.date > wb.date) return primary;

  const ageDays = Math.round((Date.now() - Date.parse(wb.date)) / 86400_000);
  return { value: wb.value, date: wb.date, outdated: ageDays > 550, annual: true };
}

async function computeRegion(code: string) {
  const region = REGIONS.find((r) => r.code === code);
  if (!region) throw new Error(`Unknown region ${code}`);

  const [policy, rawCpi, rawUnemployment] = await Promise.all([
    latest(region.policySeries),
    latest(region.cpiSeries, "yoy"),
    latest(region.unemploymentSeries),
  ]);

  const [cpi, unemployment] = await Promise.all([
    withAnnualFallback(rawCpi, code, WB_INFLATION),
    withAnnualFallback(rawUnemployment, code, WB_UNEMPLOYMENT),
  ]);

  return { ...region, stats: { policy, cpi, unemployment } };
}

export const worldRouter = createRouter({
  region: publicQuery.input(RegionInput).query(async ({ input }) => {
    const r = await cached(cacheKey("world:region:v4", input), 60 * MIN, () =>
      computeRegion(input.region),
    );
    return { ...r.data, stale: r.stale, updatedAt: r.updatedAt };
  }),
});
