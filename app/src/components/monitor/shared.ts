import type { inferRouterOutputs } from "@trpc/server";
import { BRAND_GREEN } from "@/lib/brandColors";
import type { AppRouter } from "../../../api/router";

export type MonitorOutputs = inferRouterOutputs<AppRouter>["monitor"];
export type Quake = MonitorOutputs["quakes"]["quakes"][number];
export type MilFlight = MonitorOutputs["milFlights"]["flights"][number];
export type GeoArticle = MonitorOutputs["news"]["articles"][number];
export type NewsPoint = MonitorOutputs["news"]["points"][number];
export type NewsArc = MonitorOutputs["news"]["arcs"][number];
export type Zone = MonitorOutputs["zones"]["zones"][number];
export type PmEvent = MonitorOutputs["pm"]["events"][number];
export type TradeCorridor = MonitorOutputs["trade"]["corridors"][number];
export type TradePartner =
  MonitorOutputs["trade"]["byCountry"][string]["partners"][number];
export type TradeCountry = MonitorOutputs["trade"]["byCountry"][string];
export type CountryOverview = NonNullable<
  MonitorOutputs["country"]["overview"]
>;
export type TapeQuote = MonitorOutputs["tape"]["quotes"][number];

export type Mode = "econ" | "news";
export type Projection = "globe" | "flat";
export type SidePanelId = "feed" | "tdi" | "desk" | "pm";
export type Importance = "critical" | "high" | "medium" | "low" | "info";
export type LiveLayerId =
  | "seis"
  | "ais"
  | "mil"
  | "zone"
  | "pm"
  | "trade"
  | "pop"
  | "power"
  | "news"
  | "live"
  | "ticker";

export const IMPORTANCE_CHIPS: {
  id: Importance;
  letter: string;
  color: string;
}[] = [
  { id: "critical", letter: "C", color: "#FF3333" },
  { id: "high", letter: "H", color: "#FF8A1F" },
  { id: "medium", letter: "M", color: "#C8A000" },
  { id: "low", letter: "L", color: BRAND_GREEN },
  { id: "info", letter: "I", color: "#4A90D9" },
];

export const IMPORTANCE_COLOR: Record<Importance, string> = {
  critical: "#FF3333",
  high: "#FF8A1F",
  medium: "#C8A000",
  low: BRAND_GREEN,
  info: "#4A90D9",
};

export const IMPORTANCE_RANK: Record<Importance, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

export const RISK_COLOR: Record<string, string> = {
  CRITICAL: "#FF3333",
  HIGH: "#FF8A1F",
  MEDIUM: "#C8A000",
  LOW: BRAND_GREEN,
};

export const QUAKE_COLOR: Record<string, string> = {
  MAJOR: "#FF3333",
  STRONG: "#FF8A1F",
  MODERATE: "#C8A000",
  LIGHT: "#6A7380",
};

export const MIL_COLOR: Record<string, string> = {
  fighter: "#FF3333",
  bomber: "#FF3333",
  attack: "#FF8A1F",
  drone: "#A855F7",
  awacs: "#FF8A1F",
  tanker: "#FF8A1F",
  recon: "#4A90D9",
  isr: "#4A90D9",
  patrol: "#4A90D9",
  transport: "#6A7380",
  helo: "#6A7380",
  trainer: "#6A7380",
  vip: "#C8C8D2",
  unknown: "#9A9AA8",
};

export const POP_COLORS = [
  "#151228",
  "#2C2359",
  "#4A3B94",
  BRAND_GREEN,
  "#C48A12",
  "#C43020",
] as const;

export const TRADE_EXPORT = "#FACC15";
export const TRADE_IMPORT = "#4A90D9";

export const LAYER_META: {
  id: LiveLayerId;
  label: string;
  wired: boolean;
}[] = [
  { id: "seis", label: "SEIS", wired: true },
  { id: "mil", label: "MIL", wired: true },
  { id: "zone", label: "ZONE", wired: true },
  { id: "pm", label: "PM", wired: true },
  { id: "trade", label: "TRADE", wired: true },
  { id: "pop", label: "POP", wired: true },
  { id: "news", label: "NEWS", wired: true },
  { id: "ticker", label: "TICKER", wired: true },
];

/**
 * Layers that own a click before the country underneath them does.
 * The PM calque is deliberately absent: a market is painted as the country it
 * is about, and swallowing the click there would cost you the country card.
 */
export const OBJECT_LAYER_IDS = [
  "quakes-clusters",
  "quakes-cluster-count",
  "quakes-core",
  "quakes-ring",
  "mil-icon",
  "news-clusters",
  "news-cluster-count",
  "news-points",
  "news-points-core",
  "news-points-hit",
  "news-arcs",
  "news-arc-fly",
  "news-heads",
  "zones-fill",
  "zones-line",
  "zones-label",
  "quakes-label",
  "trade-arc-hit",
  "trade-arc",
] as const;

export const VERDICT_STYLE: Record<string, string> = {
  solid: "bg-up text-white",
  healthy: "bg-up-dim text-up",
  stable: "border border-border text-text-secondary",
  mixed: "border border-border text-text-muted",
  strained: "bg-warn/20 text-warn",
  fragile: "bg-down-dim text-down",
  critical: "bg-down text-white",
  insufficient: "border border-dashed border-border-strong text-text-disabled",
};

export const LINE_TONE: Record<string, string> = {
  up: "bg-up",
  "mid-up": "bg-up/70",
  neutral: "bg-text-disabled",
  "mid-down": "bg-down/70",
  down: "bg-down",
  none: "bg-transparent",
};

export function popBand(n: number): number {
  if (n < 1_000_000) return 0;
  if (n < 10_000_000) return 1;
  if (n < 50_000_000) return 2;
  if (n < 150_000_000) return 3;
  if (n < 1_000_000_000) return 4;
  return 5;
}

const RTF = new Intl.RelativeTimeFormat("en", {
  numeric: "always",
  style: "narrow",
});

export function relTime(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 15) return "Just now";
  if (s < 60) return RTF.format(-s, "second");
  if (s < 3600) return RTF.format(-Math.round(s / 60), "minute");
  if (s < 86400) return RTF.format(-Math.round(s / 3600), "hour");
  return RTF.format(-Math.round(s / 86400), "day");
}

export function flagClass(iso2: string): string {
  return `fi fi-${iso2.toLowerCase()} inline-block h-3.5 w-[18px] bg-cover`;
}

/** $T / $B / $M for TRADE volumes. */
export function formatUsd(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
}

export type InfoSelection =
  | { kind: "quake"; id: string }
  | { kind: "mil"; id: string }
  | { kind: "news-arc"; id: string }
  | { kind: "news-point"; id: string }
  | { kind: "zone"; id: string }
  | { kind: "pm"; id: string }
  | { kind: "trade"; id: string };
