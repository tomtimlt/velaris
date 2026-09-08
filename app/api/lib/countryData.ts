/**
 * Per-country Overview figures for the Monitor fiche.
 *
 * Five of the six lines come from World Bank (one request per indicator for
 * every country). The policy rate is the weak spot of that source, so the
 * ten FRED series already wired in Macro World fill G10 / China and the
 * rest of the world shows a dash — which the spec treats as a first-class
 * outcome, not a bug.
 */
import { fetchFredSeries } from "./fred";
import {
  fetchWorldBankAll,
  WB_CURRENT_ACCOUNT,
  WB_DEBT,
  WB_GDP_GROWTH,
  WB_INFLATION,
  WB_POPULATION,
  WB_UNEMPLOYMENT,
  type WorldBankCountryPoint,
} from "./worldbank";
import {
  scoreCurrentAccount,
  scoreDebt,
  scoreGdp,
  scoreInflation,
  scoreUnemployment,
  toneOf,
  verdictOf,
  type LineTone,
  type Verdict,
} from "./monitorVerdict";
import { allCountries } from "./countries";

export type OverviewLine = {
  key: "gdp" | "rate" | "inflation" | "unemployment" | "debt" | "current";
  label: string;
  value: number | null;
  unit: string;
  period: string | null;
  annual: boolean;
  stale: boolean;
  tone: LineTone;
};

export type CountryOverview = {
  iso2: string;
  name: string;
  nameFr: string;
  lines: OverviewLine[];
  verdict: Verdict;
  dotted: boolean;
  freshShare: number;
};

export type PopRow = { iso2: string; value: number; date: string };

const POLICY_FRED: Record<string, string> = {
  US: "DFEDTARU",
  CA: "IRSTCI01CAM156N",
  FR: "ECBDFR",
  DE: "ECBDFR",
  IT: "ECBDFR",
  ES: "ECBDFR",
  NL: "ECBDFR",
  GB: "IUDSOIA",
  CH: "IRSTCI01CHM156N",
  JP: "IRSTCI01JPM156N",
  CN: "IR3TIB01CNM156N",
  AU: "IRSTCI01AUM156N",
  NZ: "IR3TIB01NZM156N",
};

const LABELS: Record<OverviewLine["key"], { label: string; unit: string }> = {
  gdp: { label: "GDP Growth", unit: "%" },
  rate: { label: "Interest Rate", unit: "%" },
  inflation: { label: "Inflation", unit: "%" },
  unemployment: { label: "Unemployment", unit: "%" },
  debt: { label: "Debt/GDP", unit: "% GDP" },
  current: { label: "Current Acct", unit: "% GDP" },
};

const STALE_ANNUAL_DAYS = 550;
const STALE_MONTHLY_DAYS = 150;

function periodOf(iso: string | undefined, annual: boolean): string | null {
  if (!iso) return null;
  if (annual || iso.length === 4) return iso.slice(0, 4);
  const [y, m] = iso.slice(0, 10).split("-");
  if (!y || !m) return iso.slice(0, 4);
  return `${m}/${y}`;
}

function isStale(iso: string | undefined, annual: boolean): boolean {
  if (!iso) return false;
  const t = Date.parse(iso.length === 4 ? `${iso}-12-31` : iso);
  if (!Number.isFinite(t)) return false;
  const age = (Date.now() - t) / 86400_000;
  return age > (annual ? STALE_ANNUAL_DAYS : STALE_MONTHLY_DAYS);
}

function indexByIso(rows: WorldBankCountryPoint[]): Map<string, WorldBankCountryPoint> {
  return new Map(rows.map((r) => [r.iso2, r]));
}

function line(
  key: OverviewLine["key"],
  point: { value: number; date: string } | null,
  annual: boolean,
  score: ((v: number) => number) | null,
): OverviewLine {
  const meta = LABELS[key];
  if (!point) {
    return { key, label: meta.label, value: null, unit: meta.unit, period: null, annual, stale: false, tone: "none" };
  }
  return {
    key,
    label: meta.label,
    value: point.value,
    unit: meta.unit,
    period: periodOf(point.date, annual),
    annual,
    stale: isStale(point.date, annual),
    tone: toneOf(score ? score(point.value) : 3),
  };
}

async function latestFred(series: string): Promise<{ value: number; date: string } | null> {
  try {
    const raw = await fetchFredSeries(series);
    const last = raw[raw.length - 1];
    return last ? { value: last.value, date: last.date } : null;
  } catch {
    return null;
  }
}

export async function computeCountryLayer(): Promise<{
  overviews: CountryOverview[];
  population: PopRow[];
}> {
  const [gdp, cpi, unemp, debt, ca, pop] = await Promise.all([
    fetchWorldBankAll(WB_GDP_GROWTH),
    fetchWorldBankAll(WB_INFLATION),
    fetchWorldBankAll(WB_UNEMPLOYMENT),
    fetchWorldBankAll(WB_DEBT),
    fetchWorldBankAll(WB_CURRENT_ACCOUNT),
    fetchWorldBankAll(WB_POPULATION),
  ]);

  const policyEntries = await Promise.all(
    Object.entries(POLICY_FRED).map(async ([iso2, series]) => [iso2, await latestFred(series)] as const),
  );
  const policy = new Map(policyEntries);

  const g = indexByIso(gdp);
  const p = indexByIso(cpi);
  const u = indexByIso(unemp);
  const d = indexByIso(debt);
  const c = indexByIso(ca);

  const overviews: CountryOverview[] = [];
  for (const country of allCountries()) {
    const lines: OverviewLine[] = [
      line("gdp", g.get(country.iso2) ?? null, true, scoreGdp),
      line("rate", policy.get(country.iso2) ?? null, false, null),
      line("inflation", p.get(country.iso2) ?? null, true, scoreInflation),
      line("unemployment", u.get(country.iso2) ?? null, true, scoreUnemployment),
      line("debt", d.get(country.iso2) ?? null, true, scoreDebt),
      line("current", c.get(country.iso2) ?? null, true, scoreCurrentAccount),
    ];
    const scored = lines
      .filter((l) => l.value != null && l.key !== "rate")
      .map((l) => {
        const v = l.value as number;
        if (l.key === "gdp") return scoreGdp(v);
        if (l.key === "inflation") return scoreInflation(v);
        if (l.key === "unemployment") return scoreUnemployment(v);
        if (l.key === "debt") return scoreDebt(v);
        return scoreCurrentAccount(v);
      });
    const present = lines.filter((l) => l.value != null);
    const annualShare = present.length === 0 ? 1 : present.filter((l) => l.annual).length / present.length;
    const { verdict, dotted } = verdictOf(scored, annualShare);
    const fresh = present.filter((l) => !l.stale).length;
    overviews.push({
      iso2: country.iso2,
      name: country.name,
      nameFr: country.nameFr,
      lines,
      verdict,
      dotted,
      freshShare: present.length === 0 ? 0 : fresh / present.length,
    });
  }

  const population: PopRow[] = pop.map((r) => ({ iso2: r.iso2, value: r.value, date: r.date }));
  return { overviews, population };
}
