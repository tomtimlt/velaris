# Research — Sources de données réelles (sans clé API)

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
| **ECB Data Portal** | `data-api.ecb.europa.eu/service/data/YC/…?format=csvdata` | Courbe de taux zone euro (voir « Interest Rates » plus bas pour les 8 banques) |
| **World Bank** | `api.worldbank.org/v2/country/{ISO2}/indicator/{ID}?format=json` | Fallback annuel CPI / chômage hors US |
| **RSS** | investingLive, FXStreet, Investing.com, CNBC, MarketWatch | Ticker + squawk Market Live |
| **YouTube live** | `youtube.com/embed/live_stream?channel={ID}` | Bloomberg TV `UCIALMKvObZNtJ6AmdCLP7Lg`, Yahoo Finance `UCEAZeUIeJs0IjQiqTCdVSIg` |
| **Radio** | BBC World Service, France Info (icecast) | Barre radio EN/FR |

## Vérifié NON FONCTIONNEL — ne pas réessayer

- **Stooq** — sert désormais un challenge JavaScript anti-bot. La « chaîne Yahoo → Stooq » du plan initial est morte, remplacée par des fallbacks par classe d'actif.
- **ForexFactory** (`nfs.faireconomy.media/ff_calendar_*.json`) — fonctionne mais **ne contient aucun champ `actual`**, même pour les événements passés, et renvoie 429 en rafale. Conservé en fallback uniquement.
- **Séries OCDE sur FRED** — largement discontinuées : `JPNCPIALLMINMEI` s'arrête en 2021, `BOERUKM` en 2017, `LRHUTTTTEZM156S` en 2023, `LRHUTTTTCHM156S` renvoie 404. D'où SONIA (`IUDSOIA`) pour le taux BoE et le fallback World Bank.

## Interest Rates — taux directeurs et courbes

Vérifié **depuis l'egress Vercel (iad1)** le 24/09/2026, via une Vercel Sandbox :
c'est la contrainte qui compte, pas la machine de dev. Tout est sans clé ; le
code est dans `app/api/lib/rateSources.ts`. Une seule requête par source couvre
~6 semaines, ce qui reconstruit la courbe du jour et les trajectoires d'il y a
1 semaine / 1 mois.

| Banque | Taux directeur | Courbe |
|---|---|---|
| **FED** | NY Fed `markets.newyorkfed.org/api/rates/unsecured/effr/search.json` (borne haute `targetRateTo`) | US Treasury par curve XML, un mois par requête |
| **ECB** | ECB Data Portal `FM/D.U2.EUR.4F.KR.DFR.LEV` (taux de dépôt) | ECB Data Portal `YC/…SR_3M+…+SR_30Y` (une requête, `detail=dataonly`) |
| **BOE** | BoE IADB `IUDBEDR` (Bank Rate) | Courbe **OIS SONIA** officielle BoE : `latest-yield-curve-data.zip` (mois en cours) + `oisddata.zip` (archive 12 Mo, cache 12 h). Zip d'xlsx lu par `xlsx.ts`, sans dépendance |
| **BOJ** | BIS `WS_CBPOL` (JP) | MOF Japon `jgbcme.csv` (mois en cours) + `historical/jgbcme_all.csv` (1,2 Mo, cache 12 h) |
| **RBA** | RBA F1 `FIRMMCRTD` (cash rate target) ; ASX puis BIS en secours | RBA F1 bank bills 1/3/6M + F2 obligations 2/3/5/10 ans (F2 hebdomadaire) |
| **BOC** | Valet `V39079` | Valet T-bills `V80691342/44/45/46` (hebdo) + benchmarks `BD.CDN.{2,3,5,7,10}YR`, `LONG` |
| **SNB** | `data.snb.ch/api/cube/snbgwdzid` (`LZ`, publié chaque semaine) | `data.snb.ch/api/warehouse/cube/SNB1A.SNB.NSS.KZS.EID` (spot Confédération, quotidien) |
| **RBNZ** | BIS `WS_CBPOL` (NZ) | TradingView `scanner.tradingview.com/global/scan` (`TVC:NZ03MY…NZ10Y`, avec `Perf.W` / `Perf.1M` pour l'historique) — **seule source non officielle** |

Le BIS (`stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.{zone}`) recopie le
taux officiel de chaque banque avec quelques jours de retard ; il sert de secours
quand la série de la banque ne répond pas. Il publie la Fed au milieu de sa
fourchette : +12,5 pb pour revenir à la borne haute.

Ne marche pas depuis Vercel — ne pas réessayer :

- **FRED** — coupe les connexions Vercel (HTTP/2 `INTERNAL_ERROR`). C'était la source de BOE/BOJ/RBA/BOC/SNB/RBNZ, d'où les 500 en prod.
- **RBNZ** (`www.rbnz.govt.nz`, `api.rbnz.govt.nz`) — challenge JavaScript Cloudflare, 403 pour tout serveur.
- **OCDE SDMX** (`sdmx.oecd.org`) — timeout à 30 s depuis Vercel. Sur DBnomics, `DF_FINMARK` a des mois de retard.
- **SNB `rendoblid`** — plus mis à jour depuis 2025 (remplacé par le cube warehouse ci-dessus).
- **RBA OIS** (`FIRMMOIS*D`) — arrêtés en décembre 2022 ; les T-notes en 2013.
- **BoE IADB** — ne publie que les zéro-coupon 5/10/20 ans, pas de court terme : d'où le zip OIS.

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
