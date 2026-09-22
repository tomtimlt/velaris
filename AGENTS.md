# Velaris — conventions du repo

Le produit s’appelle **Velaris**. Ne pas le renommer d’après un remote git, un ancien nom de repo, ou un identifiant de package.

**Toute nouvelle branche part de `origin/master` actuel.** C’est l’arbre produit. Ne pas rediscover l’historique git, ne pas partir d’une ancienne feature, d’un remote renommé, ni de `cursor/velaris-logos-fddc` / `cursor/laravel-backend-admin-6943` (déjà mergées dans `master`).

```bash
git fetch origin
git checkout -b cursor/<slug> origin/master   # ou claude/<slug> / thomas/<slug>
```

Ce fichier est la source de vérité unique pour les humains et les agents qui travaillent ici : stack, git, Vercel, et ce qu’il ne faut pas faire. Il ne remplace pas le contexte produit (`plan.md`, `info.md`).

Accent marque : `#109757`. Surfaces : `#000000`.

## 1. Snapshot projet

Dashboard macro / trading (style TradingView), données de marché réelles, sans clé API obligatoire par défaut.

**L’arbre produit est `origin/master`** (après [PR #5](https://github.com/tomtimlt/velaris/pull/5)) : landing ouverte (un bouton Enter terminal), ticker TradingView, switch heatmap / World, planisphère en aplats. Pas de Laravel / PHP.

- Frontend : React + Vite + TypeScript + Tailwind, sous `app/`
- API : Hono + tRPC, sous `app/api/`
- Déploiement : une seule fonction serverless Vercel, produite par `app/scripts/vercel-build.mjs` (Vite + handler Hono)

Un seul package npm (`app/package.json`). **Ce n’est pas un monorepo.** Clone : [tomtimlt/velaris](https://github.com/tomtimlt/velaris). Trunk : `master`. Toujours `git fetch origin` avant de brancher.

## 2. Frontières de stack

**Autorisé** : React, Vite, TypeScript, Hono, tRPC, Tailwind, Node serverless sur Vercel.

**Interdit** sans discussion explicite avec Thomas d’abord :

- Laravel / PHP
- un second backend, un second serveur, ou une nouvelle stack à côté de Hono/tRPC

Précédent : `cursor/laravel-backend-admin-6943` a un temps ajouté un backend PHP/Laravel entier (227 fichiers) sans que ça ait été demandé. Le PHP a été retiré, puis **cette branche a été mergée dans `master` (PR #5)** : le delta utile (landing ouverte, ticker, heatmap/World, planisphère) **est le produit sur `master`**. Ne pas recréer ni rebrancher depuis cette branche. **La leçon tient toujours : pas de second backend.**

Si une tâche semble exiger une techno hors liste, s’arrêter et demander avant d’écrire du code.

## 3. Deux `vercel.json`

Il y a `vercel.json` à la racine et `app/vercel.json`. Les deux existent parce que le build (`app/scripts/vercel-build.mjs`) s’adapte selon le **Root Directory** Vercel.

**Root Directory confirmé** (21 septembre 2026, projet `prj_1geYbIfQxcKtA67XnwyvdZ4Bu1GY`, équipe `envie1`) : **racine du repo** (`rootDirectory: null`). Ce n’est pas `app/`. Source : payload du bot Vercel sur [PR #6](https://github.com/tomtimlt/velaris/pull/6) (`"rootDirectory":null`) + les commandes racine réellement utilisées.

Le fichier lu au build est donc `vercel.json` à la racine :

- `installCommand`: `npm install --prefix app`
- `buildCommand`: `node app/scripts/vercel-build.mjs`

`app/vercel.json` n’est **pas** celui du projet actuel (il servirait seulement si le Root Directory passait à `app/`). Ne supprimer **aucun** des deux tant qu’une passe suivante n’a pas décidé de retirer le doublon. La confirmation est faite ; la suppression n’est pas faite ici.

## 4. Contexte produit

- `plan.md` — plan produit + journal de build (français)
- `info.md` — sources de données, ce qui marche / ce qui ne marche plus (français)

Ne pas les traduire ni les restructurer sans qu’on le demande. Les contraintes de design vivent dans `plan.md`.

## 5. Branches et pull requests

**Toujours brancher depuis `origin/master` actuel** (`git fetch origin` d’abord). Cursor, Claude et les humains : même règle.

Ne pas partir de :

- `cursor/velaris-logos-fddc` (mergée, PR #3 — ce n’est plus une base de travail)
- `cursor/laravel-backend-admin-6943` (mergée, PR #5 — le produit est déjà sur `master`)
- un ancien nom de remote / dossier (`fucktrader`, `fcknovex`, …)

Tout le monde (humain et agents) passe par une pull request. **Ne jamais pousser `master`.** `master` ne reçoit que des merges de PR. C’est aussi ce qui déclenche le commentaire automatique Vercel (lien de preview) — un push direct ne le génère pas.

Préfixes :

- `cursor/<slug>` — Cursor
- `claude/<slug>` — Claude Code
- `thomas/<slug>` — Thomas
- `pi/<provider>-<model>/<slug>` — Pi (harness agent). La branche annote le **provider et le modèle** de la session qui la crée ou la pousse (variables d’env `PI_PROVIDER` / `PI_MODEL`, `/` remplacés par `-`) puis la fonctionnalité. Exemple : `pi/opencode-go-qwen3.8-max/nav-pro-mode`.

## 6. Vérifier l’état Vercel réel

Ne pas déduire « c’est en prod » ou « c’est déployé » depuis le seul git local.

- Équipe : `envie1`
- Projet : `velaris`
- Id projet : `prj_1geYbIfQxcKtA67XnwyvdZ4Bu1GY`
- Dashboard : [vercel.com/envie1/velaris](https://vercel.com/envie1/velaris)

Réglages confirmés le 21 septembre 2026 (outils Vercel, pas une déduction git) :

- **Production Branch** : `master` (default GitHub = `master` ; les déploiements git de `master` ont `target: production` ; les autres branches ont `target: null` = Preview). Rien à changer.
- **Intégration GitHub** : preview sur les branches / PRs, production sur les merges dans `master`. Un *promote* / redeploy manuel peut aussi coller les aliases Production sur une preview (arrivé pour `cursor/laravel-backend-admin-6943`).
- **Root Directory** : racine du repo — voir §3.
- **Bot Vercel** : commente les PR avec le lien Preview (vérifié sur [PR #6](https://github.com/tomtimlt/velaris/pull/6) ; aussi #3 et #5). Check GitHub : `Vercel` + `Vercel Preview Comments`.
- **Domaines projet** (tous `gitBranch: null` → Production, aucun scopé à une branche) :
  - `velaris-envie1.vercel.app`
  - `velaris-trading.vercel.app` (présent sur le projet, pas dans le plan d’origine)
- `fcknovex.vercel.app` n’est plus un alias de ce projet (liste vide). Ancien nom ; des restes `fcknovex-git-…` existent encore.
- **SSO previews** : inchangé (`all_except_custom_domains`). Ne pas y toucher.

Les previews sont protégées par SSO (sauf domaines custom). Une URL `*.vercel.app` de preview n’est pas publique.

## 7. Inventaire des branches

Ce snapshot **peut être périmé**. Le régénérer avant de s’y fier :

```bash
git branch -a -v
```

Relevé du 21 septembre 2026 (`git fetch origin --prune` puis `git branch -a -v`) :

```
* cursor/agents-md-conventions                           f455a57 Document the confirmed Vercel Root Directory in AGENTS.md.
  remotes/origin/HEAD                                    -> origin/master
  remotes/origin/claude/vercel-project-visibility-u623n4 182e0cf Add AGENTS.md/CLAUDE.md and a PR workflow for shared visibility.
  remotes/origin/cursor/agents-md-conventions            e552f61 Document the confirmed Vercel Root Directory in AGENTS.md.
  remotes/origin/cursor/premium-pass-8071                ffe13ae Phase 5: interaction polish — active:scale press states, unify transitions on duration-150, fix Dropdown row hover
  remotes/origin/cursor/velaris-brand-logos-d3b8         321cf49 Add Velaris mark, lockup, and wordmark to app chrome and landing
  remotes/origin/master                                  47f09df Merge pull request #5 from tomtimlt/cursor/laravel-backend-admin-6943
```

Notes (même date, également périmables) :

- **Base de travail : `origin/master` uniquement.** Le produit (landing ouverte, ticker, heatmap/World, planisphère) y est déjà. Logos (PR #3) puis [PR #5](https://github.com/tomtimlt/velaris/pull/5) sont dans cet arbre.
- `dev` et `cursor/calendar-ticker-asset-board` : supprimées (ancêtre / identique à l’ancien master).
- `cursor/velaris-logos-fddc` : mergée (PR #3) puis supprimée — ne plus s’en servir comme base.
- `cursor/laravel-backend-admin-6943` : mergée (PR #5) puis supprimée — ne plus s’en servir comme base.
- `cursor/premium-pass-8071` : rebasée sur `master` (PR #1).
- `cursor/velaris-brand-logos-d3b8` : **gardée** — pas un sous-ensemble de fddc (PNGs `app/public/brand/` + header MacroOverview uniques).
- `claude/vercel-project-visibility-u623n4` : copie plus courte des fichiers de visibilité — **ne pas merger** ; préférer [PR #6](https://github.com/tomtimlt/velaris/pull/6).

## 8. Identité des commits

- **Thomas** : un seul nom (`Thomas`) et l’email `thomaslhostete855@gmail.com`. Ne pas réintroduire les variantes historiques (`Thomas` / `Thomas L'hostete` / `thomas L'hostete`, parfois un autre email). La config git du **laptop** de Thomas n’est pas faite ici — autre passe.
- **Cursor** : identité labellisée `Cursor Agent` (`cursoragent@cursor.com`) — garder.
- **Claude Code** : trailer `Co-Authored-By` déjà ajouté par l’outil — le garder.
- **Pi** : nom d’auteur labellisé harness + provider + modèle — `pi (<provider>/<model>)` (ex. `pi (opencode-go/qwen3.8-max)`), posé en début de session via `git config user.name` **local au repo** (pas global). **L’email du commit doit être mappé à un compte GitHub vérifiable** — en pratique celui de Thomas (`thomas.lhostete@viacesi.fr`, lié à `tomtimlt`) : avec un email inventé, Vercel bloque le déploiement (« GitHub couldn’t verify an account for the commit ») et la preview ne build pas. L’annotation provider/modèle se lit donc dans le nom d’auteur et la branche `pi/…` (§5), pas dans l’email.

L’auteur d’une PR doit rester lisible d’un coup d’œil sur GitHub / Vercel.

## 9. Ne pas faire

- Ne pas introduire une nouvelle stack (Laravel, PHP, second backend, autre framework) sans discussion.
- Ne pas pousser directement sur `master`.
- Ne pas brancher depuis une ancienne feature (`cursor/velaris-logos-fddc`, `cursor/laravel-backend-admin-6943`, …) : toujours `origin/master`.
- Ne pas supprimer un `vercel.json` sans décision explicite (Root Directory = racine, confirmé ; les deux fichiers restent).
- Ne pas supposer qu’une preview SSO est visible publiquement.
- Ne pas committer avec un email d’auteur non rattaché à un compte GitHub connu de Vercel : le déploiement est bloqué avant le build (vérification d’auteur côté Vercel).
- Ne pas renommer Velaris d’après un remote git ou un ancien nom de repo.
