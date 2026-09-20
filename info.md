# Research — Sources de données réelles (sans clé API)

> **STALE (section design/palette uniquement)** — la section « Palette (fond noir) »
> ci-dessous et toute mention de « radius 0 » décrivent l'ancien thème et ne reflètent
> plus l'app. La palette et les rayons vivants sont dans `app/src/index.css` (`:root`
> pour le thème clair par défaut, `.dark` pour le thème sombre). Les sources de données
> ci-dessous restent à jour.

Toutes testées depuis la machine de dev. Dernière vérification : **16/08/2026**.

## Vérifié FONCTIONNEL

| Source | Endpoint | Sert à |
|---|---|---|
| **Frankfurter** (BCE) | `api.frankfurter.dev/v1/{start}..?base=USD&symbols=…` | Currency strength ; fallback FX (toutes les paires se dérivent de la base USD) |
| **Yahoo Finance v8** | `query1.finance.yahoo.com/v8/finance/chart/{SYMBOL}?range=&interval=1d` | Source principale de tous les historiques de prix. **Rate-limite fort** : 429 dès ~10 requêtes rapprochées, d'où la concurrence limitée à 4 + retry |
| **FRED** (CSV, sans clé) | `fred.stlouisfed.org/graph/fredgraph.csv?id={SERIES}` | Macro Data (historique complet depuis 1947), courbe US, fallback indices |
| **LBMA** | `prices.lbma.org.uk/json/{gold_pm\|silver\|platinum_pm}.json` | Fallback métaux précieux, historique quotidien sur des décennies |
| **Coinbase** | `api.exchange.coinbase.com/products/{PAIR}/candles?granularity=86400\|900` | Fallback crypto — quotidien **et intraday 15 min** (BTC, ETH, SOL, XRP, DOGE) |
| **TradingView** | `economic-calendar.tradingview.com/events?from=&to=&countries=` | Economic Calendar — **seule source sans clé qui publie les valeurs `actual`** |
| **CFTC Socrata** | `publicreporting.cftc.gov/resource/6dca-aqww.json` | COT, DMX, Direction Overview |
| **Kalshi** | `api.elections.kalshi.com/trade-api/v2/markets?series_ticker=KXFEDDECISION` | Probabilités de marché par réunion FOMC ; fallback du radar de prédiction |
| **Polymarket** | `gamma-api.polymarket.com/events?tag_slug=economy` + `clob.polymarket.com/prices-history` | Prediction Radar. **Bloqué par l'ANJ en France** — nécessite un VPN, sinon bascule sur Kalshi |
| **ECB Data Portal** | `data-api.ecb.europa.eu/service/data/YC/…?format=csvdata` | Courbe de taux zone euro |
| **World Bank** | `api.worldbank.org/v2/country/{ISO2}/indicator/{ID}?format=json` | Fallback annuel CPI / chômage hors US |
| **RSS** | investingLive, FXStreet, Investing.com, CNBC, MarketWatch | Ticker + squawk Market Live |
| **YouTube live** | `youtube.com/embed/live_stream?channel={ID}` | Bloomberg TV `UCIALMKvObZNtJ6AmdCLP7Lg`, Yahoo Finance `UCEAZeUIeJs0IjQiqTCdVSIg` |
| **Radio** | BBC World Service, France Info (icecast) | Barre radio EN/FR |

## Vérifié NON FONCTIONNEL — ne pas réessayer

- **Stooq** — sert désormais un challenge JavaScript anti-bot. La « chaîne Yahoo → Stooq » du plan initial est morte, remplacée par des fallbacks par classe d'actif.
- **ForexFactory** (`nfs.faireconomy.media/ff_calendar_*.json`) — fonctionne mais **ne contient aucun champ `actual`**, même pour les événements passés, et renvoie 429 en rafale. Conservé en fallback uniquement.
- **Séries OCDE sur FRED** — largement discontinuées : `JPNCPIALLMINMEI` s'arrête en 2021, `BOERUKM` en 2017, `LRHUTTTTEZM156S` en 2023, `LRHUTTTTCHM156S` renvoie 404. D'où SONIA (`IUDSOIA`) pour le taux BoE et le fallback World Bank.

## Intraday (fenêtre 24H)

Yahoo (`range=1d&interval=15m`) est la seule source intraday pour le forex, les
indices et les matières premières. Coinbase couvre la crypto en 15 min. Tous les
autres fallbacks sont end-of-day : sur une fenêtre 24H, un actif que Yahoo refuse
est **omis** plutôt que tracé avec des bougies quotidiennes mal étiquetées, et le
sélecteur d'actifs l'affiche en « no data ».

**CAC 40 (`^FCHI`) n'a aucun fallback** — testés sans succès : Boursorama (410 Gone),
Stooq (mort), FRED (`SPASTT01FRM661N` est mensuel, inutilisable sur 30 jours).
Il s'affiche quand Yahoo répond.

## Palette (fond noir)

Surfaces : `#000000` → panneau `#0B0B0D` → surélevé `#15151A` → input `#1C1C22`.
Vert `#00D26A` (10,4:1 sur noir), rouge `#FF3B4E` (6,0:1), plus ambre, bleu,
violet, cyan, lime et rose — tous ≥ 6:1.

Trois tokens de texte, parce qu'un seul ne suffit pas sur du noir :
- `text-secondary` `#9A9AA8` — calibré pour passer 4,5:1 sur `bg-input`, pas
  seulement sur le noir (le texte secondaire vit souvent sur les surfaces).
- `text-muted` `#85859A` — métadonnées (unités, sources, tirets vides).
- `text-disabled` `#4E4E58` — **uniquement** les contrôles inactifs, volontairement
  sous AA (les éléments désactivés en sont exemptés).

`accent` `#4C8DFF` est réglé pour briller en trait sur fond noir ; il ne tient
que 3,2:1 sous du texte blanc, d'où `accent-solid` `#2A66D8` pour les surfaces
pleines (segment actif, boutons primaires). Audit de contraste passé à 0 échec
sur toutes les pages.

## Pièges rencontrés

- **FRED encode les observations manquantes en champ vide**, pas seulement en `.` — `Number("")` vaut `0`, ce qui créait un faux -100 % sur le CPI d'octobre 2025 (shutdown). Filtrer explicitement.
- Le glissement annuel doit se calculer **par appariement de dates**, pas par décalage d'index : un trou dans la série décale tout le reste.
- Le cache mémoire est **versionné par clé** (`calendar:v2`, `rates:outlook:v2`…) : sans ça un process en cours continue de servir l'ancienne forme de payload après un changement de code.
