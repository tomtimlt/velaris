# Velaris

Terminal macro / trading (style TradingView) : données de marché réelles, sans clé API obligatoire.

Clone depuis [tomtimlt/velaris](https://github.com/tomtimlt/velaris). Frontend React + Vite, API Hono + tRPC.

## Conventions & état du projet

Les conventions de branches/PR, les frontières de stack et l'identité des commits sont documentées dans [`AGENTS.md`](./AGENTS.md). Déployé sur Vercel (équipe `envie1`, projet `velaris`) — `master` est la branche de production ; toute modification passe par une branche préfixée (`cursor/`, `claude/`, `thomas/`) + une pull request.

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
