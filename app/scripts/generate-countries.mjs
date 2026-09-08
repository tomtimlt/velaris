import { readFileSync, writeFileSync } from "node:fs";

const meta = JSON.parse(readFileSync("scripts/country-meta.json", "utf8"));

/** Extra states missing from 110m, still useful as news origins. */
const EXTRA = [
  { iso2: "SG", iso3: "SGP", name: "Singapore", nameFr: "Singapour", lon: 103.82, lat: 1.35 },
  { iso2: "HK", iso3: "HKG", name: "Hong Kong", nameFr: "Hong Kong", lon: 114.17, lat: 22.32 },
  { iso2: "BH", iso3: "BHR", name: "Bahrain", nameFr: "Bahreïn", lon: 50.54, lat: 26.03 },
  { iso2: "MT", iso3: "MLT", name: "Malta", nameFr: "Malte", lon: 14.38, lat: 35.94 },
];

/**
 * Extra detection terms. Fragments are inserted as-is into the alternation
 * (already include word boundaries when needed).
 */
const ALIASES = {
  US: ["united states", "u\\.s\\.a\\.?", "u\\.s\\.(?!\\w)", "white house", "pentagon", "wall street", "federal reserve", "\\bfomc\\b", "\\bfed\\b"],
  GB: ["united kingdom", "britain", "british", "england", "\\buk\\b", "bank of england", "\\bboe\\b", "downing street"],
  CN: ["\\bchina\\b", "chinese", "beijing", "shanghai", "\\bpboc\\b", "people's republic of china"],
  FR: ["\\bfrance\\b", "french", "paris", "macron", "\\bbdf\\b"],
  DE: ["\\bgermany\\b", "german", "berlin", "bundesbank", "\\bbuba\\b", "scholz", "merkel"],
  JP: ["\\bjapan\\b", "japanese", "tokyo", "bank of japan", "\\bboj\\b", "yen"],
  RU: ["\\brussia\\b", "russian", "moscow", "kremlin", "putin"],
  UA: ["\\bukraine\\b", "ukrainian", "kyiv", "kiev", "zelensky"],
  IR: ["\\biran\\b", "iranian", "tehran", "teheran", "irgc"],
  IL: ["\\bisrael\\b", "israeli", "netanyahu", "idf", "tel aviv", "gaza"],
  PS: ["\\bpalestine\\b", "palestinian", "gaza", "west bank", "hamas"],
  SA: ["saudi arabia", "saudi", "riyadh", "mbs", "aramco"],
  AE: ["united arab emirates", "\\buae\\b", "emirates", "abu dhabi", "dubai"],
  QA: ["\\bqatar\\b", "qatari", "doha"],
  TR: ["\\bturkey\\b", "turkish", "t[uü]rkiye", "ankara", "istanbul", "erdogan"],
  IN: ["\\bindia\\b", "indian", "new delhi", "mumbai", "rbi", "modi"],
  PK: ["\\bpakistan\\b", "pakistani", "islamabad", "karachi"],
  KR: ["south korea", "south korean", "seoul", "\\bbok\\b"],
  KP: ["north korea", "dprk", "pyongyang", "kim jong"],
  TW: ["\\btaiwan\\b", "taiwanese", "taipei"],
  AU: ["\\baustralia\\b", "australian", "canberra", "sydney", "\\brba\\b"],
  CA: ["\\bcanada\\b", "canadian", "ottawa", "toronto", "\\bboc\\b", "bank of canada"],
  BR: ["\\bbrazil\\b", "brazilian", "bras[ií]lia", "lula"],
  MX: ["\\bmexico\\b", "mexican", "mexico city"],
  AR: ["\\bargentina\\b", "argentine", "buenos aires", "milei"],
  ZA: ["south africa", "south african", "johannesburg", "pretoria"],
  NG: ["\\bnigeria\\b", "nigerian", "abuja", "lagos"],
  EG: ["\\begypt\\b", "egyptian", "cairo", "sisi"],
  IQ: ["\\biraq\\b", "iraqi", "baghdad"],
  SY: ["\\bsyria\\b", "syrian", "damascus", "assad"],
  YE: ["\\byemen\\b", "yemeni", "houthi", "houthis", "sanaa"],
  LB: ["\\blebanon\\b", "lebanese", "beirut", "hezbollah"],
  JO: ["jordanian", "amman", "\\bjordan\\b"],
  KW: ["\\bkuwait\\b", "kuwaiti"],
  OM: ["\\boman\\b", "omani", "muscat"],
  BH: ["\\bbahrain\\b", "bahraini", "manama"],
  SG: ["\\bsingapore\\b", "singaporean"],
  HK: ["hong kong"],
  NZ: ["new zealand", "kiwi", "wellington", "\\brbnz\\b"],
  CH: ["\\bswitzerland\\b", "swiss", "zurich", "geneva", "\\bsnb\\b"],
  IT: ["\\bitaly\\b", "italian", "rome", "meloni"],
  ES: ["\\bspain\\b", "spanish", "madrid", "sanchez"],
  NL: ["\\bnetherlands\\b", "dutch", "holland", "amsterdam", "the hague"],
  PL: ["\\bpoland\\b", "polish", "warsaw"],
  GR: ["\\bgreece\\b", "greek", "athens"],
  SE: ["\\bsweden\\b", "swedish", "stockholm", "riksbank"],
  NO: ["\\bnorway\\b", "norwegian", "oslo", "norges bank"],
  DK: ["\\bdenmark\\b", "danish", "copenhagen"],
  FI: ["\\bfinland\\b", "finnish", "helsinki"],
  AT: ["\\baustria\\b", "austrian", "vienna"],
  BE: ["\\bbelgium\\b", "belgian", "brussels"],
  PT: ["\\bportugal\\b", "portuguese", "lisbon"],
  IE: ["\\bireland\\b", "irish", "dublin"],
  CZ: ["\\bczechia\\b", "czech republic", "prague"],
  HU: ["\\bhungary\\b", "hungarian", "budapest", "orban"],
  RO: ["\\bromania\\b", "romanian", "bucharest"],
  BG: ["\\bbulgaria\\b", "bulgarian", "sofia"],
  HR: ["\\bcroatia\\b", "croatian", "zagreb"],
  RS: ["\\bserbia\\b", "serbian", "belgrade"],
  BA: ["bosnia", "bosnian", "sarajevo"],
  XK: ["\\bkosovo\\b", "pristina"],
  AL: ["\\balbania\\b", "albanian", "tirana"],
  MK: ["north macedonia", "macedonia", "skopje"],
  GE: ["tbilisi", "georgian", "abkhazia", "south ossetia"],
  AZ: ["\\bazerbaijan\\b", "azerbaijani", "baku"],
  AM: ["\\barmenia\\b", "armenian", "yerevan"],
  KZ: ["\\bkazakhstan\\b", "kazakh", "astana"],
  UZ: ["\\buzbekistan\\b", "uzbek", "tashkent"],
  AF: ["\\bafghanistan\\b", "afghan", "kabul", "taliban"],
  PK: ["\\bpakistan\\b", "pakistani", "islamabad"],
  BD: ["\\bbangladesh\\b", "bangladeshi", "dhaka"],
  LK: ["sri lanka", "colombo"],
  MM: ["\\bmyanmar\\b", "burma", "burmese", "naypyidaw"],
  TH: ["\\bthailand\\b", "thai", "bangkok"],
  VN: ["\\bvietnam\\b", "vietnamese", "hanoi"],
  KH: ["\\bcambodia\\b", "cambodian", "phnom penh"],
  ID: ["\\bindonesia\\b", "indonesian", "jakarta"],
  MY: ["\\bmalaysia\\b", "malaysian", "kuala lumpur"],
  PH: ["\\bphilippines\\b", "filipino", "manila"],
  CL: ["\\bchile\\b", "chilean", "santiago"],
  CO: ["\\bcolombia\\b", "colombian", "bogot[aá]"],
  PE: ["\\bperu\\b", "peruvian", "lima"],
  VE: ["\\bvenezuela\\b", "venezuelan", "caracas", "maduro"],
  CU: ["\\bcuba\\b", "cuban", "havana"],
  ET: ["\\bethiopia\\b", "ethiopian", "addis ababa"],
  KE: ["\\bkenya\\b", "kenyan", "nairobi"],
  TZ: ["\\btanzania\\b", "tanzanian", "dodoma", "dar es salaam"],
  GH: ["\\bghana\\b", "ghanaian", "accra"],
  CI: ["ivory coast", "c[oô]te d'ivoire", "ivoirian"],
  SN: ["\\bsenegal\\b", "senegalese", "dakar"],
  MA: ["\\bmorocco\\b", "moroccan", "rabat", "casablanca"],
  DZ: ["\\balgeria\\b", "algerian", "algiers"],
  TN: ["\\btunisia\\b", "tunisian", "tunis"],
  LY: ["\\blibya\\b", "libyan", "tripoli"],
  SD: ["\\bsudan\\b", "sudanese", "khartoum"],
  SS: ["south sudan", "juba"],
  SO: ["\\bsomalia\\b", "somali", "mogadishu"],
  CD: ["democratic republic of the congo", "dr congo", "drc", "kinshasa"],
  CG: ["republic of the congo", "brazzaville"],
  TD: ["chadian", "n['’]djamena", "tchad"],
  NE: ["nigerien", "niamey"],
  ML: ["\\bmali\\b", "malian", "bamako"],
  BF: ["burkina faso", "ouagadougou"],
  GN: ["\\bguinea\\b", "conakry"],
  GQ: ["equatorial guinea"],
  GW: ["guinea-bissau", "guinea bissau"],
  PG: ["papua new guinea"],
  NZ: ["new zealand"],
  AR: ["\\bargentina\\b"],
  UY: ["\\buruguay\\b", "uruguayan", "montevideo"],
  PY: ["\\bparaguay\\b", "paraguayan", "asunci[oó]n"],
  BO: ["\\bbolivia\\b", "bolivian", "la paz"],
  EC: ["\\becuador\\b", "ecuadorian", "quito"],
  PA: ["\\bpanama\\b", "panamanian"],
  CR: ["costa rica", "costa rican"],
  GT: ["\\bguatemala\\b", "guatemalan"],
  HN: ["\\bhonduras\\b", "honduran"],
  SV: ["el salvador", "salvadoran", "bukele"],
  NI: ["\\bnicaragua\\b", "nicaraguan"],
  HT: ["\\bhaiti\\b", "haitian", "port-au-prince"],
  DO: ["dominican republic"],
  JM: ["\\bjamaica\\b", "jamaican"],
  CU: ["\\bcuba\\b"],
  PR: ["puerto rico"],
  IS: ["\\biceland\\b", "icelandic", "reykjavik"],
  EE: ["\\bestonia\\b", "estonian", "tallinn"],
  LV: ["\\blatvia\\b", "latvian", "riga"],
  LT: ["\\blithuania\\b", "lithuanian", "vilnius"],
  SK: ["\\bslovakia\\b", "slovak", "bratislava"],
  SI: ["\\bslovenia\\b", "slovenian", "ljubljana"],
  MD: ["\\bmoldova\\b", "moldovan", "chisinau"],
  BY: ["\\bbelarus\\b", "belarusian", "minsk", "lukashenko"],
  CY: ["\\bcyprus\\b", "cypriot", "nicosia"],
  MT: ["\\bmalta\\b", "maltese"],
  LU: ["\\bluxembourg\\b"],
  MC: ["\\bmonaco\\b"],
  AD: ["\\bandorra\\b"],
  SM: ["san marino"],
  VA: ["vatican"],
  LI: ["liechtenstein"],
  MN: ["\\bmongolia\\b", "mongolian", "ulaanbaatar"],
  NP: ["\\bnepal\\b", "nepalese", "kathmandu"],
  BT: ["\\bbhutan\\b"],
  LA: ["\\blaos\\b", "laotian", "vientiane"],
  MO: ["\\bmacau\\b", "macao"],
  FJ: ["\\bfiji\\b", "fijian"],
  PG: ["papua new guinea"],
  SB: ["solomon islands"],
  VU: ["\\bvanuatu\\b"],
  WS: ["\\bsamoa\\b"],
  TO: ["\\btonga\\b"],
  NC: ["new caledonia"],
  PF: ["french polynesia", "tahiti"],
  GL: ["\\bgreenland\\b"],
  IS: ["\\biceland\\b"],
  ZA: ["south africa"],
  NA: ["\\bnamibia\\b", "namibian", "windhoek"],
  BW: ["\\bbotswana\\b"],
  ZW: ["\\bzimbabwe\\b", "zimbabwean", "harare"],
  ZM: ["\\bzambia\\b", "zambian", "lusaka"],
  MW: ["\\bmalawi\\b"],
  MZ: ["\\bmozambique\\b", "mozambican", "maputo"],
  AO: ["\\bangola\\b", "angolan", "luanda"],
  CM: ["\\bcameroon\\b", "cameroonian", "yaounde"],
  GA: ["\\bgabon\\b", "gabonese"],
  CG: ["republic of the congo"],
  RW: ["\\brwanda\\b", "rwandan", "kigali"],
  UG: ["\\buganda\\b", "ugandan", "kampala"],
  SD: ["\\bsudan\\b"],
  ER: ["\\beritrea\\b", "eritrean"],
  DJ: ["\\bdjibouti\\b"],
  MG: ["\\bmadagascar\\b", "malagasy", "antananarivo"],
  MU: ["\\bmauritius\\b"],
  SC: ["\\bseychelles\\b"],
  CV: ["cape verde", "cabo verde"],
  GM: ["\\bgambia\\b", "gambian"],
  SL: ["sierra leone"],
  LR: ["\\bliberia\\b", "liberian", "monrovia"],
  MR: ["\\bmauritania\\b", "mauritanian"],
  TN: ["\\btunisia\\b"],
  LY: ["\\blibya\\b"],
  OM: ["\\boman\\b"],
  YE: ["\\byemen\\b"],
  AF: ["\\bafghanistan\\b"],
  TM: ["\\bturkmenistan\\b", "ashgabat"],
  KG: ["\\bkyrgyzstan\\b", "bishkek"],
  TJ: ["\\btajikistan\\b", "dushanbe"],
};

const DISPLAY = {
  US: ["United States", "États-Unis"],
  CN: ["China", "Chine"],
  GB: ["United Kingdom", "Royaume-Uni"],
  CD: ["DR Congo", "RDC"],
  CG: ["Congo", "Congo"],
  TZ: ["Tanzania", "Tanzanie"],
  CZ: ["Czechia", "Tchéquie"],
  MK: ["North Macedonia", "Macédoine du Nord"],
  MM: ["Myanmar", "Birmanie"],
  CI: ["Ivory Coast", "Côte d'Ivoire"],
  KR: ["South Korea", "Corée du Sud"],
  KP: ["North Korea", "Corée du Nord"],
  AE: ["United Arab Emirates", "Émirats arabes unis"],
};

const SKIP_DETECT = new Set(["AQ", "EH", "TF", "GS", "FK"]);

function escapeLit(s) {
  return String(s ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function defaultTerms(name, nameFr) {
  const terms = new Set();
  const add = (s) => {
    const t = s.trim();
    if (t && t.length >= 4) terms.add(t.toLowerCase());
  };
  add(name);
  add(nameFr);
  return [...terms];
}

function buildSource(iso2, name, nameFr) {
  const aliases = ALIASES[iso2] ?? [];
  const terms = aliases.length ? aliases : defaultTerms(name, nameFr).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (SKIP_DETECT.has(iso2) || terms.length === 0) return null;
  const body = terms
    .map((t) => (t.startsWith("\\b") || t.includes("\\b") ? t : `\\b${t}\\b`))
    .join("|");
  return `/${body}/i`;
}

const rows = [];
const seen = new Set();

for (const m of [...meta, ...EXTRA]) {
  if (seen.has(m.iso2)) continue;
  seen.add(m.iso2);
  const [name, nameFr] = DISPLAY[m.iso2] ?? [m.name ?? m.iso2, m.name_fr ?? m.nameFr ?? m.name ?? m.iso2];
  rows.push({
    iso2: m.iso2,
    iso3: m.iso3,
    name,
    nameFr,
    lon: m.lon,
    lat: m.lat,
    re: buildSource(m.iso2, name, nameFr),
  });
}

rows.sort((a, b) => a.iso2.localeCompare(b.iso2));

const body = rows
  .map((r) => {
    const re = r.re ? `re: ${r.re}` : "re: null";
    return `  { iso2: '${r.iso2}', iso3: '${r.iso3}', name: '${escapeLit(r.name)}', nameFr: '${escapeLit(r.nameFr)}', lon: ${r.lon}, lat: ${r.lat}, ${re} },`;
  })
  .join("\n");

const file = `/**
 * Country register for Monitor: ISO codes, centroids, and headline detection.
 *
 * Detection is the same idea as api/lib/assetTags.ts — word-boundary regexes
 * over English (and a few French) names, gentilés and capitals. Order of
 * testing is longest-source first so "Papua New Guinea" wins over "Guinea".
 */
export type Country = {
  iso2: string;
  iso3: string;
  name: string;
  nameFr: string;
  lon: number;
  lat: number;
};

type Row = Country & { re: RegExp | null };

const ROWS: Row[] = [
${body}
];

const BY_ISO2 = new Map(ROWS.map((r) => [r.iso2, r]));
const BY_ISO3 = new Map(ROWS.map((r) => [r.iso3, r]));

/** Longest pattern first so compound names beat their suffix. */
const DETECT = ROWS.filter((r) => r.re)
  .slice()
  .sort((a, b) => (b.re?.source.length ?? 0) - (a.re?.source.length ?? 0));

function toCountry(row: Row): Country {
  return { iso2: row.iso2, iso3: row.iso3, name: row.name, nameFr: row.nameFr, lon: row.lon, lat: row.lat };
}

export function allCountries(): Country[] {
  return ROWS.map(toCountry);
}

export function countryByIso2(iso2: string): Country | undefined {
  const row = BY_ISO2.get(iso2.toUpperCase());
  return row ? toCountry(row) : undefined;
}

export function countryByIso3(iso3: string): Country | undefined {
  const row = BY_ISO3.get(iso3.toUpperCase());
  return row ? toCountry(row) : undefined;
}

/** Bare ISO tokens used in headlines. Case-sensitive so "us" the pronoun does not fire. */
const ISO_TOKEN = /\\b(US|UK|UAE|USA|DRC|GB)\\b/g;
const ISO_ALIAS: Record<string, string> = { UK: "GB", UAE: "AE", USA: "US", DRC: "CD", US: "US", GB: "GB" };

export function countriesIn(title: string): Country[] {
  const hits: { iso2: string; index: number; length: number; country: Country }[] = [];

  for (const row of DETECT) {
    if (!row.re) continue;
    const m = row.re.exec(title);
    if (!m) continue;
    hits.push({ iso2: row.iso2, index: m.index, length: m[0].length, country: toCountry(row) });
  }

  ISO_TOKEN.lastIndex = 0;
  let tok: RegExpExecArray | null;
  while ((tok = ISO_TOKEN.exec(title))) {
    const code = ISO_ALIAS[tok[1]] ?? tok[1];
    const row = BY_ISO2.get(code);
    if (!row || hits.some((h) => h.iso2 === row.iso2)) continue;
    hits.push({ iso2: row.iso2, index: tok.index, length: tok[0].length, country: toCountry(row) });
  }

  const kept = hits.filter(
    (h, i) =>
      !hits.some(
        (o, j) =>
          j !== i &&
          o.length > h.length &&
          o.index <= h.index &&
          o.index + o.length >= h.index + h.length,
      ),
  );
  kept.sort((a, b) => a.index - b.index);
  const seenIso = new Set<string>();
  const out: Country[] = [];
  for (const h of kept) {
    if (seenIso.has(h.iso2)) continue;
    seenIso.add(h.iso2);
    out.push(h.country);
  }
  return out;
}
`;

writeFileSync("api/lib/countries.ts", file);

const geoPath = "public/geo/countries-110m.geojson";
const geo = JSON.parse(readFileSync(geoPath, "utf8"));
const byIso = new Map(rows.map((r) => [r.iso2, r]));
for (const f of geo.features) {
  const row = byIso.get(f.properties.iso2);
  if (!row) continue;
  f.properties.name = row.name;
  f.properties.name_fr = row.nameFr;
}
writeFileSync(geoPath, JSON.stringify(geo));
console.log("wrote", rows.length, "countries");
