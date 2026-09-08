/**
 * Military ADS-B positions from adsb.lol — public, no key.
 *
 * The operator has said a key may be required later. Callers must treat an
 * empty list as "nothing to show", not as a hard failure: a dark sky is how
 * the calque reads when the feed is refused or the theatre is silent.
 */
import { fetchJson } from "./http";

export type MilClass =
  | "fighter"
  | "bomber"
  | "attack"
  | "recon"
  | "awacs"
  | "patrol"
  | "drone"
  | "tanker"
  | "isr"
  | "transport"
  | "helo"
  | "trainer"
  | "vip"
  | "unknown";

export type MilFlight = {
  hex: string;
  callsign: string;
  registration: string | null;
  type: string | null;
  klass: MilClass;
  altFl: number | null;
  speedKt: number | null;
  track: number | null;
  squawk: string | null;
  lon: number;
  lat: number;
  seenAt: string;
  onGround: boolean;
};

type RawAc = {
  hex?: string;
  flight?: string;
  r?: string;
  t?: string;
  alt_baro?: number | string;
  gs?: number;
  track?: number;
  squawk?: string;
  lat?: number;
  lon?: number;
  seen?: number;
  seen_pos?: number;
  gnd?: boolean;
};

const TYPE_CLASS: Record<string, MilClass> = {
  F16: "fighter",
  F15: "fighter",
  F15E: "fighter",
  F18: "fighter",
  F18H: "fighter",
  F18S: "fighter",
  FA18: "fighter",
  F22: "fighter",
  F35: "fighter",
  F35A: "fighter",
  F35B: "fighter",
  F35C: "fighter",
  SU27: "fighter",
  SU30: "fighter",
  SU34: "fighter",
  SU35: "fighter",
  MIG29: "fighter",
  MIG31: "fighter",
  J20: "fighter",
  J10: "fighter",
  J11: "fighter",
  J16: "fighter",
  TYPHOON: "fighter",
  EFAN: "fighter",
  RAFA: "fighter",
  GRIF: "fighter",
  F4: "fighter",
  F5: "fighter",
  KFIR: "fighter",
  M346: "fighter",
  B52: "bomber",
  B1: "bomber",
  B2: "bomber",
  TU95: "bomber",
  TU160: "bomber",
  TU22: "bomber",
  H6: "bomber",
  A10: "attack",
  SU25: "attack",
  SU24: "attack",
  AH64: "attack",
  H64: "attack",
  U2: "recon",
  U2S: "recon",
  RC135: "recon",
  P8: "patrol",
  P3: "patrol",
  P1: "patrol",
  CP140: "patrol",
  E3CF: "awacs",
  E3TF: "awacs",
  E3TJ: "awacs",
  E99: "awacs",
  E767: "awacs",
  E2: "awacs",
  A50: "awacs",
  KJ2000: "awacs",
  MQ9: "drone",
  MQ1: "drone",
  RQ4: "drone",
  RQ1: "drone",
  TB2: "drone",
  KC135: "tanker",
  K35R: "tanker",
  KC10: "tanker",
  KC46: "tanker",
  A330: "tanker",
  A310: "tanker",
  IL78: "tanker",
  C17: "transport",
  C130: "transport",
  C30J: "transport",
  C5M: "transport",
  C5: "transport",
  A400: "transport",
  IL76: "transport",
  AN12: "transport",
  AN26: "transport",
  Y20: "transport",
  H60: "helo",
  UH60: "helo",
  CH47: "helo",
  CH53: "helo",
  V22: "helo",
  MI8: "helo",
  MI17: "helo",
  MI24: "helo",
  T38: "trainer",
  T6: "trainer",
  T7A: "trainer",
  HAWK: "trainer",
  GLF5: "vip",
  GLF6: "vip",
  C37A: "vip",
  C32: "vip",
  C40: "vip",
};

const HIGH_VALUE = new Set<MilClass>(["fighter", "bomber", "drone", "attack", "awacs"]);

export function classOf(type: string | null | undefined): MilClass {
  if (!type) return "unknown";
  const key = type.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (TYPE_CLASS[key]) return TYPE_CLASS[key];
  for (const [code, klass] of Object.entries(TYPE_CLASS)) {
    if (key.startsWith(code)) return klass;
  }
  return "unknown";
}

export function zOrderOf(klass: MilClass): number {
  return HIGH_VALUE.has(klass) ? 10 : 1;
}

function altFl(raw: number | string | undefined): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.round(raw / 100);
  if (raw === "ground") return 0;
  return null;
}

export function projectFlight(raw: RawAc): MilFlight | null {
  if (typeof raw.lat !== "number" || typeof raw.lon !== "number") return null;
  const hex = (raw.hex ?? "").toLowerCase();
  if (!hex) return null;
  const type = raw.t ?? null;
  const klass = classOf(type);
  const seenSec = raw.seen_pos ?? raw.seen ?? 0;
  return {
    hex,
    callsign: (raw.flight ?? "").trim() || hex.toUpperCase(),
    registration: raw.r ?? null,
    type,
    klass,
    altFl: altFl(raw.alt_baro),
    speedKt: typeof raw.gs === "number" ? Math.round(raw.gs) : null,
    track: typeof raw.track === "number" ? Math.round(raw.track) : null,
    squawk: raw.squawk ?? null,
    lon: raw.lon,
    lat: raw.lat,
    seenAt: new Date(Date.now() - seenSec * 1000).toISOString(),
    onGround: raw.gnd === true || raw.alt_baro === "ground",
  };
}

export async function fetchMilFlights(): Promise<MilFlight[]> {
  const raw = await fetchJson<{ ac?: RawAc[] }>("https://api.adsb.lol/v2/mil", { timeoutMs: 12000 });
  return (raw.ac ?? []).map(projectFlight).filter((f): f is MilFlight => f != null);
}
