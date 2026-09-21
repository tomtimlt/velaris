# Velaris

Terminal macro / trading (style TradingView) : données de marché réelles, sans clé API obligatoire.

Frontend React + Vite, API Hono + tRPC.

## État du projet & conventions

L’arbre produit est **`origin/master`** (landing ouverte, ticker, heatmap/World, planisphère). Toute nouvelle branche part de là. Conventions : [`AGENTS.md`](./AGENTS.md). Projet Vercel : équipe `envie1`, projet `velaris` (`prj_1geYbIfQxcKtA67XnwyvdZ4Bu1GY`).

## Lancer en local

```bash
cd app
npm install
npm run dev
```

L’app s’ouvre sur [http://127.0.0.1:3000](http://127.0.0.1:3000).

Les clés (Anthropic, admin, MyFXBook, LLM local) sont optionnelles. Copier `app/.env.example` vers `app/.env` seulement si tu en as besoin.

## Pages

Macro Pulse, Asset Board, Global View, Direction, Trend Grid, Live Tape, Charts, Event Calendar, Rates, Macro Stats, Seasonality, Correlations, Microstructure, DMX, COT, Risk, Polymarket Radar, Articles, Daily Brief, Backtest, Quant Lab, Pairs, Alerts, AI Bias.

Sources documentées dans `info.md`. Plan produit dans `plan.md`.

## Tests

```bash
cd app
npm test
```
