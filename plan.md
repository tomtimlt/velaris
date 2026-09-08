# Plan — Terminal Macro/Trading (style TradingView, données réelles)

## Contraintes design (non négociables)
- Style TradingView : angulaire, **aucun border-radius**, dense, professionnel
- Thème sombre (gris anthracite/noir), accents verts/rouges pour up/down
- **Pas de "//" décoratifs**, pas de micro-textes épars, pas de nom de projet en bas de page
- PAS une copie du design Novex des captures — layout original, épuré, droit
- Interface en anglais

## Décisions (user = no preference → orchestrateur tranche)
- Page 1 : **Macro Overview** (dashboard principal)
- Données : APIs gratuites sans clé — Yahoo Finance (FX, indices, matières premières), Frankfurter/BCE (taux FX), Polymarket (probas), Stooq fallback
- IA (AI Bias) : en dernier, après toutes les pages data

## Architecture
- Frontend : React + TypeScript + Tailwind + shadcn (style overrides : radius 0)
- Backend : Hono + tRPC + Drizzle (proxy APIs publiques, cache, agrégation) — nécessaire pour contourner CORS et cacher les données
- Skills : `vibecoding-webapp-swarm` (orchestration) → `webapp-building-swarm` (frontend) + `backend-building-swarm` (API) via `swarm-workspace`

## Étape 1 — Page Macro Overview (cette session)
Widgets :
1. Macro Drivers (3 drivers pondérés, éditables côté serveur)
2. Macro Scenarios (base/bull/bear avec probabilités)
3. Risk Sentiment gauge (0-100, calculé depuis VIX-like, SPX, DXY, JPY, or)
4. Currency Strength/Volatility chart (7 jours, 8 devises G10 depuis données FX réelles)
5. Bandeau horloges sessions (Paris/London/NY/Tokyo) + ticker news (RSS gratuit)
Livraison : version web prévisualisable (website_version_manager)

## Étape 2 — Les 12 pages restantes — LIVRÉ (16/08/2026)
Asset Overview, Macro World, Direction Overview, Market Live, Economic Calendar,
Interest Rates, Macro Data, Seasonality, Asset Correlation, DMX, COT,
Polymarket Radar. **AI Bias reste en placeholder** (faite séparément par l'utilisateur).

Construites sur une couche de primitives partagées : `src/components/macro/chart/`
(LineChart, BarChart, Sparkline, Gauge, LegendRail + maths pures) et
`src/components/macro/primitives/` (Select, MultiSelect, SegmentedControl,
DataTable, Modal, Bars, StatCard…). Les routes sont déclarées dans
`src/pages/registry.ts` ; toute entrée de nav absente du registre retombe sur
`PlaceholderPage`.

## Données — voir info.md
La chaîne « Yahoo → Stooq » du plan initial est morte (Stooq sert un challenge JS).
Remplacée par un fallback par classe d'actif : Frankfurter (FX), FRED (indices),
LBMA (métaux), Coinbase (crypto). Yahoo rate-limite fort — concurrence plafonnée à 4.

## Validation
- Chaque page : build OK, données réelles affichées, design conforme aux contraintes
- `npm test` couvre les fonctions pures (échelles, chemins SVG, transformations FRED, dérivation COT)
