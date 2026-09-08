/**
 * Desk-authored convergence zones. Editorial, like api/lib/editorial.ts —
 * republished by editing this file. The ZONE calque and the Desk panel
 * both read the same list.
 */
export type ZoneRisk = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type ZoneSignalType = "flight" | "vessel" | "seismic" | "news" | "cyber" | "nuclear";

export type ZoneSignal = {
  type: ZoneSignalType;
  label: string;
};

export type ConvergenceZone = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  radiusKm: number;
  risk: ZoneRisk;
  signals: ZoneSignal[];
  narrative: string;
  markets: string[];
};

export const ZONES_UPDATED_AT = "2026-08-25T06:00:00Z";

export const CONVERGENCE_ZONES: ConvergenceZone[] = [
  {
    id: "hormuz",
    name: "Strait of Hormuz",
    lat: 26.57,
    lon: 56.25,
    radiusKm: 180,
    risk: "CRITICAL",
    signals: [
      { type: "vessel", label: "Tanker transits well below seasonal baseline" },
      { type: "news", label: "Sanctions / energy-war headlines clustering on Iran" },
      { type: "flight", label: "ISR orbits over the Gulf" },
    ],
    narrative:
      "Oil chokepoint between Iran and Oman, ~20% of global seaborne crude. Desk is treating the drop in transits as a priced disruption, not a reporting lag — tankers, containers and dry bulk are all off together.",
    markets: ["Will Hormuz close this year?", "Brent above $90"],
  },
  {
    id: "gaza-levant",
    name: "Levant",
    lat: 31.5,
    lon: 35.0,
    radiusKm: 220,
    risk: "HIGH",
    signals: [
      { type: "news", label: "Evacuation orders and dual-use strikes" },
      { type: "flight", label: "Combat air activity over the eastern Med" },
    ],
    narrative:
      "The news tape and the air picture are pointing at the same strip. A HIGH rather than CRITICAL because the market has already absorbed the baseline conflict; what would upgrade it is a widening into energy infrastructure or a second front.",
    markets: ["Israel-Hamas ceasefire by year-end"],
  },
  {
    id: "taiwan-strait",
    name: "Taiwan Strait",
    lat: 24.5,
    lon: 119.5,
    radiusKm: 280,
    risk: "MEDIUM",
    signals: [
      { type: "flight", label: "ADIZ incursions above the 90-day median" },
      { type: "news", label: "Election / blockade language in the tape" },
      { type: "vessel", label: "Grey-zone coast-guard presence" },
    ],
    narrative:
      "A slow-burn theatre: enough military and diplomatic signal to keep on the board, not enough of a discrete event to reprice semiconductors in a single session. Watch for a jump in ADIZ counts or a named exercise.",
    markets: ["China-Taiwan military action"],
  },
  {
    id: "black-sea",
    name: "Black Sea / Ukraine",
    lat: 46.5,
    lon: 32.0,
    radiusKm: 350,
    risk: "HIGH",
    signals: [
      { type: "flight", label: "Transport and ISR corridors into the theatre" },
      { type: "news", label: "Grain / energy infrastructure hits" },
      { type: "vessel", label: "Grain corridor traffic" },
    ],
    narrative:
      "The war is priced; what the desk is watching is whether the week's tape is about territory or about the commodity infrastructure that still moves wheat and gas into Europe.",
    markets: ["Russia-Ukraine ceasefire"],
  },
  {
    id: "red-sea",
    name: "Bab el-Mandeb / Red Sea",
    lat: 13.0,
    lon: 43.2,
    radiusKm: 240,
    risk: "MEDIUM",
    signals: [
      { type: "vessel", label: "Rerouting around the Cape still elevated" },
      { type: "news", label: "Houthi claim cycle" },
    ],
    narrative:
      "The shipping diversion is the tell, not the day's claim. As long as the Cape route stays the default for boxes, the zone stays on the board even on a quiet news day.",
    markets: ["Red Sea shipping disruption"],
  },
];
