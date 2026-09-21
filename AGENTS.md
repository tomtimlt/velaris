# Conventions du repo — Velaris

Ce fichier est la source de vérité pour tout agent (Cursor, Claude Code, ou autre) et pour tout humain qui travaille sur ce repo. Il complète `plan.md` (plan produit) et `info.md` (sources de données) — ceux-ci restent le contexte produit, celui-ci est le contexte process/infra.

## Aperçu du projet

Velaris est un terminal macro/trading (style TradingView), données de marché réelles, sans clé API obligatoire par défaut. Frontend React + Vite + TypeScript, API Hono + tRPC empaquetée en une seule fonction serverless Vercel (voir `app/scripts/vercel-build.mjs`). Un seul package sous `app/` — **ce n'est pas un monorepo**.

## Frontières de stack — à respecter strictement

Autorisé : React, Vite, TypeScript, Tailwind, Hono, tRPC, Node serverless sur Vercel.

Interdit sans discussion explicite avec un humain d'abord : toute nouvelle stack backend (ex. Laravel/PHP), tout second serveur, toute techno hors de cette liste.

Précédent concret à ne pas reproduire : la branche `cursor/laravel-backend-admin-6943` a ajouté tout un backend Laravel/PHP (227 fichiers, ~16 000 lignes) sans que ça ait été demandé. Si une tâche semble nécessiter une nouvelle stack ou un nouveau service, **s'arrêter et demander avant d'écrire du code.**

## Pourquoi il y a deux `vercel.json`

`vercel.json` (racine) et `app/vercel.json` existent tous les deux parce que `app/scripts/vercel-build.mjs` s'auto-détecte selon que le Root Directory configuré côté Vercel est la racine du repo ou `app/`. Ne pas supprimer l'un des deux sans avoir confirmé lequel le projet Vercel utilise réellement (dashboard Vercel → Project Settings → Root Directory).

## Contexte produit

- `plan.md` — plan produit et journal de build (français). Contraintes de design non négociables (angular, pas de border-radius, thème sombre, etc.)
- `info.md` — sources de données vérifiées (APIs gratuites, ce qui marche / ce qui ne marche pas)

Les deux sont en français — ne pas les traduire ni les restructurer sans qu'on le demande.

## Convention de branches et de PR

Plus de push direct sur `master`, pour personne (agent ou humain). Toute modification passe par une branche + une pull request. `master` ne reçoit que des merges de PR.

Préfixes de branche :
- `cursor/<slug>` — Cursor
- `claude/<slug>` — Claude Code
- `thomas/<slug>` — humain

## Identité des commits

- Agent Cursor : `Cursor Agent <cursoragent@cursor.com>` (déjà la norme observée)
- Claude Code : trailer `Co-Authored-By: Claude ... <noreply@anthropic.com>` (déjà la norme de cet outil)
- Humain : un seul nom/email cohérent (`thomaslhostete855@gmail.com`) — éviter les variantes de casse rencontrées dans l'historique ("Thomas" / "Thomas L'hostete" / "thomas L'hostete")

## Vérifier l'état réel avant d'affirmer quoi que ce soit

Projet Vercel : équipe `envie1`, projet `velaris` (id `prj_1geYbIfQxcKtA67XnwyvdZ4Bu1GY`). Avant de dire "c'est déployé" ou "c'est en prod", vérifier réellement (outils Vercel MCP si disponibles en session, sinon dashboard Vercel) plutôt que de supposer depuis le seul git local.

## Inventaire de branches

Ce snapshot peut être périmé — le régénérer avec `git branch -a -v` avant de s'y fier pour de vrai.

Au 21 septembre 2026 : `master` est le trunk. Plusieurs branches `cursor/*` sont en cours, non mergées, et divergent fortement entre elles (certaines modifient les mêmes fichiers) — vérifier les conflits potentiels avant de proposer ou faire un merge.

## À ne pas faire

- Ne pas introduire de nouvelle stack sans discussion préalable.
- Ne pas pousser directement sur `master`.
- Ne pas supposer qu'une URL de preview Vercel est accessible sans connexion — la protection SSO est activée sur les previews.
- Ne pas traduire ni restructurer `plan.md` / `info.md` sans qu'on le demande.
