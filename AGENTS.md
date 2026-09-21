# Velaris — conventions du repo

Le produit s’appelle **Velaris**. Ne pas le renommer d’après un remote git, un ancien nom de repo, ou un identifiant de package.

Ce fichier est la source de vérité unique pour les humains et les agents qui travaillent ici : stack, git, Vercel, et ce qu’il ne faut pas faire. Il ne remplace pas le contexte produit (`plan.md`, `info.md`).

Accent marque : `#109757`. Surfaces : `#000000`.

## 1. Snapshot projet

Dashboard macro / trading (style TradingView), données de marché réelles, sans clé API obligatoire par défaut.

- Frontend : React + Vite + TypeScript + Tailwind, sous `app/`
- API : Hono + tRPC, sous `app/api/`
- Déploiement : une seule fonction serverless Vercel, produite par `app/scripts/vercel-build.mjs` (Vite + handler Hono)

Un seul package npm (`app/package.json`). **Ce n’est pas un monorepo.** Clone : [tomtimlt/velaris](https://github.com/tomtimlt/velaris). Trunk : `master`.

## 2. Frontières de stack

**Autorisé** : React, Vite, TypeScript, Hono, tRPC, Tailwind, Node serverless sur Vercel.

**Interdit** sans discussion explicite avec Thomas d’abord :

- Laravel / PHP
- un second backend, un second serveur, ou une nouvelle stack à côté de Hono/tRPC

Précédent : la branche `cursor/laravel-backend-admin-6943` a ajouté un backend PHP/Laravel entier (227 fichiers) sans que ça ait été demandé. Le PHP a ensuite été retiré sur cette même branche ; le delta utile (landing ouverte, ticker, heatmap/World, planisphère) reste. **La leçon tient toujours : pas de second backend.**

Si une tâche semble exiger une techno hors liste, s’arrêter et demander avant d’écrire du code.

## 3. Deux `vercel.json`

Il y a `vercel.json` à la racine et `app/vercel.json`. Les deux existent parce que le build Vercel (`app/scripts/vercel-build.mjs`) s’adapte selon que le **Root Directory** du projet est la racine du repo ou `app/`.

Ne supprimer **aucun** des deux tant que le Root Directory réel n’est pas confirmé dans le dashboard Vercel (Project Settings → General). Ce n’est pas à trancher dans une PR de docs.

## 4. Contexte produit

- `plan.md` — plan produit + journal de build (français)
- `info.md` — sources de données, ce qui marche / ce qui ne marche plus (français)

Ne pas les traduire ni les restructurer sans qu’on le demande. Les contraintes de design vivent dans `plan.md`.

## 5. Branches et pull requests

Tout le monde (humain et agents) passe par une pull request. **Ne jamais pousser `master`.** `master` ne reçoit que des merges de PR. C’est aussi ce qui déclenche le commentaire automatique Vercel (lien de preview) — un push direct ne le génère pas.

Préfixes :

- `cursor/<slug>` — Cursor
- `claude/<slug>` — Claude Code
- `thomas/<slug>` — Thomas

## 6. Vérifier l’état Vercel réel

Ne pas déduire « c’est en prod » ou « c’est déployé » depuis le seul git local.

- Équipe : `envie1`
- Projet : `velaris`
- Id projet : `prj_1geYbIfQxcKtA67XnwyvdZ4Bu1GY`
- Dashboard : [vercel.com/envie1/velaris](https://vercel.com/envie1/velaris)

À regarder dans le dashboard (ou via les outils Vercel de la session, s’ils sont disponibles) : dernier déploiement **Production** vs **Preview**, branche de production (Settings → Git), Root Directory (Settings → General), domaines attachés.

Les previews sont protégées par SSO (sauf domaines custom). Une URL `*.vercel.app` de preview n’est pas publique.

## 7. Inventaire des branches

Ce snapshot **peut être périmé**. Le régénérer avant de s’y fier :

```bash
git branch -a -v
```

Relevé du 21 septembre 2026 (`git fetch origin --prune` puis `git branch -a -v`) :

```
* master                                                 f962044 Merge origin/master README updates into Velaris branch.
  remotes/origin/HEAD                                    -> origin/master
  remotes/origin/claude/vercel-project-visibility-u623n4 182e0cf Add AGENTS.md/CLAUDE.md and a PR workflow for shared visibility.
  remotes/origin/cursor/calendar-ticker-asset-board      f962044 Merge origin/master README updates into Velaris branch.
  remotes/origin/cursor/laravel-backend-admin-6943       83b4f31 Lock heatmap and world summary to the same slot height.
  remotes/origin/cursor/premium-pass-8071                a562a6d Phase 5: interaction polish — active:scale press states, unify transitions on duration-150, fix Dropdown row hover
  remotes/origin/cursor/velaris-brand-logos-d3b8         321cf49 Add Velaris mark, lockup, and wordmark to app chrome and landing
  remotes/origin/cursor/velaris-logos-fddc               baf978d Simplify the seasonality average and lift yearly overlays.
  remotes/origin/dev                                     be58e6e Keep Macro Data working on Vercel with keyless FRED stand-ins.
  remotes/origin/master                                  f962044 Merge origin/master README updates into Velaris branch.
```

Notes (même date, également périmables) :

- `cursor/calendar-ticker-asset-board` est identique à `master` (PR #2 mergée).
- `dev` est un ancêtre de `master`.
- `cursor/velaris-logos-fddc` et `cursor/premium-pass-8071` touchent les mêmes fichiers — vérifier avant de merger.
- `claude/vercel-project-visibility-u623n4` documente déjà des conventions similaires ; ne pas dupliquer sans comparer.

## 8. Identité des commits

- **Thomas** : un seul nom (`Thomas`) et l’email `thomaslhostete855@gmail.com`. Ne pas réintroduire les variantes historiques (`Thomas` / `Thomas L'hostete` / `thomas L'hostete`, parfois un autre email).
- **Cursor** : identité labellisée `Cursor Agent` (déjà la norme des sessions cloud).
- **Claude Code** : trailer `Co-Authored-By` déjà ajouté par l’outil — le garder.

L’auteur d’une PR doit rester lisible d’un coup d’œil sur GitHub / Vercel.

## 9. Ne pas faire

- Ne pas introduire une nouvelle stack (Laravel, PHP, second backend, autre framework) sans discussion.
- Ne pas pousser directement sur `master`.
- Ne pas supprimer un `vercel.json` avant confirmation du Root Directory.
- Ne pas supposer qu’une preview SSO est visible publiquement.
- Ne pas renommer Velaris d’après un remote git ou un ancien nom de repo.
- Ne pas créer `.cursor/rules/` tant qu’une session Cursor fraîche charge bien ce fichier.
