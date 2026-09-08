/**
 * Editorial macro content — curated, versioned, served via API.
 * Update this file to publish new drivers/scenarios (a DB-backed editor comes later).
 */

export type MacroDriver = {
  id: string;
  rank: number;
  title: string;
  weight: number; // 0-100, relative importance
  summary: string;
  assets: string[]; // impacted asset chips
  direction: "risk-on" | "risk-off" | "neutral";
};

export type MacroScenario = {
  id: "base" | "bull" | "bear";
  name: string;
  probability: number; // 0-100
  description: string;
  implications: string[];
};

export const EDITORIAL_UPDATED_AT = "2026-08-15T06:00:00Z";

export const MACRO_DRIVERS: MacroDriver[] = [
  {
    id: "fed-repricing",
    rank: 1,
    title: "US data-driven Fed repricing",
    weight: 40,
    summary:
      "Sticky US inflation and resilient labor data keep the market repricing the Fed path. Every CPI and payrolls print moves terminal-rate expectations and the dollar.",
    assets: ["USD", "US Yields", "S&P 500", "Gold"],
    direction: "neutral",
  },
  {
    id: "geopolitics-oil",
    rank: 2,
    title: "Middle East geopolitical oil premium",
    weight: 35,
    summary:
      "Supply-risk premium in crude swings with headlines. Escalation feeds inflation fears and risk-off flows; de-escalation releases the premium fast.",
    assets: ["WTI", "CAD", "Gold", "JPY"],
    direction: "risk-off",
  },
  {
    id: "ai-capex",
    rank: 3,
    title: "AI/tech capex and earnings resilience",
    weight: 25,
    summary:
      "Mega-cap AI investment keeps US growth and equity indices supported. Guidance on AI monetization is now a macro variable, not just a sector story.",
    assets: ["Nasdaq", "S&P 500", "USD"],
    direction: "risk-on",
  },
];

export const MACRO_SCENARIOS: MacroScenario[] = [
  {
    id: "base",
    name: "Gradual disinflation with contained oil shock",
    probability: 50,
    description:
      "Inflation glides lower while growth stays near trend. Central banks hold, then ease slowly. Oil premium stays contained.",
    implications: ["Range-bound dollar", "Grind higher in equities", "Carry trades perform"],
  },
  {
    id: "bull",
    name: "De-escalation and AI-driven growth",
    probability: 30,
    description:
      "Geopolitical de-escalation removes the oil premium while AI capex lifts productivity expectations. Risk assets rally, volatility compresses.",
    implications: ["USD softens", "AUD/NZD outperform", "VIX drifts lower"],
  },
  {
    id: "bear",
    name: "Escalation and inflation resurgence",
    probability: 20,
    description:
      "Supply shock reignites inflation, forcing a hawkish repricing while growth slows — the stagflationary mix.",
    implications: ["JPY/CHF bid", "Equities de-rate", "Gold extends"],
  },
];
