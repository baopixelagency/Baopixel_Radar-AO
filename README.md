# BaoPixel — Radar Appels d'offres

Veille et pipeline commercial des appels d'offres adressables par BaoPixel Digital Agency
(production audiovisuelle, photo, social media, web, branding, événementiel) au Sénégal.

L'app ne cherche pas à lister tous les marchés — des agrégateurs le font déjà. Elle **filtre
ce que BaoPixel peut réellement gagner**, le score, et suit chaque dossier de « à étudier »
jusqu'à « gagné ».

## Fonctionnement

1. Un cron quotidien (6 h) interroge les sources, dédoublonne et score chaque avis.
2. Le **Radar** affiche les avis triés par pertinence, filtrables par source, statut et score.
3. Le **Pipeline** suit les dossiers engagés en colonnes.
4. **Ajouter** permet de coller un post LinkedIn ou un mail : le texte est parsé en fiche.

### Sources collectées

| Source | Accès | Remarque |
|---|---|---|
| Marchés publics (DCMP) | recherche par mot-clé + parcours des catégories | certificat TLS auto-signé, encodage latin-1, réponses lentes (20–60 s) |
| PFONGUE | flux RSS SPIP | mélange AO et offres d'emploi, filtré sur le titre |
| SenOffre | flux Atom public | freemium : seul le flux public est lu, jamais le contenu payant |
| Marchés du Sénégal | listing HTML `/tenders` | ré-agrège le DCMP, d'où le dédoublonnage par `title_key` |
| Ajout manuel | formulaire + parseur de texte collé | LinkedIn n'est pas scrapé (mur d'auth, anti-bot, CGU) |

Le portail DCMP mérite une précision : sa **recherche par mot-clé est une archive** — sur 401
résultats pour « communication », un seul était encore ouvert. C'est le **parcours par catégorie**
(`statut=1`) qui garantit les avis en cours. Les deux voies sont donc combinées.

### Scoring

`src/lib/scoring.ts` applique des règles pondérées : signaux métier positifs (vidéo, agence de
comm, digital, web, branding…), exclusions fortes (BTP, fournitures, pharma, télécoms), puis
ajustements sur la deadline et le type de commanditaire. Le titre pèse le double de la
description. Le détail du calcul est affiché sur chaque fiche, sous « Pourquoi ce score ».

Pour ajuster le filtre, éditez `CORE_RULES` et `EXCLUSION_RULES` — c'est le seul endroit à toucher.

## Mise en route

### 1. Base de données

Dans Supabase (le projet déjà utilisé par Studio Facturation) : **SQL Editor > New query**,
coller le contenu de [`supabase_schema.sql`](supabase_schema.sql), puis **Run**.

Les tables sont préfixées `ao_` et n'interfèrent pas avec la facturation. L'authentification
étant partagée, le compte de Studio Facturation ouvre aussi le Radar.

### 2. Variables d'environnement

Copier `.env.example` vers `.env.local` et renseigner :

| Variable | Où la trouver |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | déjà remplie |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | déjà remplie (clé publique) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase > Project Settings > API > `service_role` — **secret** |
| `CRON_SECRET` | à générer : `openssl rand -hex 32` |

La clé `service_role` contourne RLS : elle ne sert qu'au cron, côté serveur, et ne doit jamais
être commitée ni exposée au navigateur.

### 3. Développement

```bash
npm run dev
```

Déclencher une collecte à la main :

```bash
curl "http://localhost:3000/api/cron/scrape?secret=VOTRE_CRON_SECRET"
```

Tester les scrapers sans écrire en base (utile quand un site change son HTML) :

```bash
npx tsx scripts/check-sources.ts
```

Tester le parseur d'annonce collée :

```bash
npx tsx scripts/check-parser.ts
```

### 4. Déploiement

L'interface va sur Vercel, la collecte sur GitHub Actions. Cette séparation
n'est pas cosmétique : le portail DCMP répond en 60 à 95 s, au-delà de ce
qu'autorise une fonction Vercel en plan Hobby. Un runner GitHub n'a pas cette
limite, et les scrapers sont du Node ordinaire qui n'a pas besoin de Vercel.

**Le dépôt**

```bash
git remote add origin git@github.com:<compte>/veille-ao.git
git push -u origin main
```

**L'interface, sur Vercel**

1. Importer le dépôt dans Vercel.
2. Renseigner les quatre variables d'environnement (Settings → Environment
   Variables). `SUPABASE_SERVICE_ROLE_KEY` reste nécessaire pour la route
   `/api/cron/scrape`, utilisable comme déclenchement manuel.
3. Rattacher le domaine : Settings → Domains → `radarao.baopixel.com`. Il faut
   au préalable **supprimer le CNAME existant** vers `baopixel.com` dans la zone
   LWS, puis poser celui que Vercel indique. Un CNAME exclut tout autre
   enregistrement sur le même nom.

**La collecte, sur GitHub Actions**

Le workflow `.github/workflows/collecte.yml` tourne chaque jour à 6 h UTC et se
déclenche aussi à la main depuis l'onglet Actions. Ajouter deux secrets dans
Settings → Secrets and variables → Actions :

| Secret | Valeur |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | l'URL du projet Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | la clé `service_role` |

Le job échoue seulement si **toutes** les sources tombent : une source
indisponible est un événement normal, déjà journalisé dans `ao_source_runs` et
visible dans l'onglet Sources.

## Ajouter une source

1. Créer `src/lib/sources/ma-source.ts` exportant un objet `Source`.
   Pour un flux RSS/Atom, `scrapeFeed()` (`sources/feed.ts`) suffit en quelques lignes.
2. L'enregistrer dans le tableau `SOURCES` de `src/lib/sources/index.ts`.
3. Vérifier avec `npx tsx scripts/check-sources.ts ma-source`.

Une source qui échoue est isolée : les autres continuent, et l'erreur apparaît dans l'onglet
**Sources** de l'app via la table `ao_source_runs`.

## Architecture

```
src/
  app/            pages (radar, pipeline, ajouter, fiche, sources, login) + cron + actions
  components/     UI
  lib/
    sources/      un module par portail, interface commune
    scoring.ts    règles de pertinence BaoPixel
    ingest.ts     dédoublonnage et écriture en base
    parse-pasted.ts  extraction depuis un post LinkedIn ou un mail
    queries.ts    lectures Supabase
```

Next.js 16 (App Router), React 19, Tailwind 4, Supabase (Postgres + Auth).
