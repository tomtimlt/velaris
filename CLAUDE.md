@AGENTS.md

## Note spécifique Claude Code

Vérifier l’état réel du projet Vercel (équipe `envie1`, projet `velaris`, id `prj_1geYbIfQxcKtA67XnwyvdZ4Bu1GY`) avec les outils Vercel disponibles dans la session. Ne pas le déduire du seul git local : il peut être en retard sur `origin`, et les previews / la production ne se lisent pas dans l’historique de commits.

## Économie de tokens : Opus réfléchit, Haiku exécute

- L’agent principal conçoit, découpe, relit et vérifie. Toute implémentation mécanique (écrire, modifier, renommer, appliquer un patch décrit) part au subagent `coder` (Haiku, `.claude/agents/coder.md`).
- Une consigne au `coder` est autonome : fichiers, lignes ou extraits exacts, résultat attendu, vérification à faire. Il ne voit pas la conversation.
- Gros fichiers : `grep -n` puis `sed -n 'A,Bp'`, jamais une lecture entière. Grosses réponses MCP : les sauver dans le scratchpad et les lire avec `jq` / Python.
- Réponses courtes à Thomas, en français, avec tutoiement. Pas de récap de ce qui est déjà acquis.

## Boutique Shopify BEGIN (travail en cours dans cette session)

Le repo ne contient pas ce thème : il se modifie via le MCP Shopify (`graphql_query` / `graphql_mutation`).

- **Thème de travail : « BEGIN Store Maquette »** (`gid://shopify/OnlineStoreTheme/208190603609`, brouillon). Le thème publié (MAIN) est « BEGIN Store Maquette Black and White » (`208188866905`) : ne jamais y écrire, ne jamais publier (Thomas publie lui-même).
- Avant chaque écriture : relire `themes { id name role }`. Si la maquette est devenue MAIN, s’arrêter et demander une copie.
- **Envoi d’un fichier** : `stagedUploadsCreate` (FILE, text/plain) → POST multipart (`up.sh` du scratchpad) → `themeFilesUpsert` avec `body {type: URL}` → relire `checksumMd5` jusqu’à ce qu’il égale le md5 local. `themeFilesDelete` est bloqué : supprimer à la main.
- **Fichiers clés** : `sections/begin-espace.liquid` (cartes membre 3D), `snippets/begin-account.liquid` (connexion, carte qui vole), `snippets/begin-bot.liquid` (bot), `snippets/begin-mobile.liquid` (menu), `layout/maquette.liquid`.
- **Connexion** : toujours `/customer_authentication/login?return_to=/pages/espace`, jamais `routes.account_login_url` (qui mène à la page Commandes de Shopify).
- **Tester en local avant d’envoyer** : rendu python-liquid, puis captures Playwright (Chromium : `/opt/pw-browsers/chromium`).

### Règles produit (Thomas)

- D.A noir et blanc : anonymat (cagoule) et identité (empreinte). Le bot garde la même D.A : blanc avec empreinte grise, ou noir avec empreinte blanche.
- Ne rien inventer : retours, moyens de paiement, avantages. Demander.
- Discuter d’une idée n’est pas l’appliquer : modifier le site seulement quand c’est demandé.
- Flashs ≤ 3 par seconde.
- Perf : jamais de grosses data-URL (SVG, etc.) dans des variables CSS qui changent à chaque image. Animer avec `transform` / `opacity` et mettre en pause hors écran.
