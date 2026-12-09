# Syndic SaaS

SaaS multi-tenant de gestion de copropriété (Maroc), vendu aux sociétés de gestion de syndic.
Référence : cahier des charges et document d'architecture technique du projet.

## Organisation du monorepo

| Dossier | Rôle |
| --- | --- |
| `packages/finance` | `@syndic/finance` : calculs purs (répartition aux tantièmes, échéanciers, échelonnement libre, imputation, situation de paiement). Partagé API / web / mobile. |
| `packages/shared` | `@syndic/shared` : schémas Zod et types partagés. |
| `apps/api` | API NestJS 11 + Drizzle sur PostgreSQL 16 avec Row Level Security. |
| `apps/web` | Front Next.js 16 (App Router, Tailwind 4, next-intl) : espace gestion et portail copropriétaire web, français et arabe (RTL). |
| `apps/mobile` | Application Expo (SDK 58) : portail copropriétaire iOS / Android, français et arabe. |

## Isolation multi-tenant

- Chaque table métier porte `tenant_id` ; une politique RLS `tenant_id = app_tenant_id()` filtre toutes les lectures et écritures.
- L'API ouvre une transaction par opération et pose `SET LOCAL app.tenant_id` / `app.user_id`.
- Trois rôles PostgreSQL : `syndic_owner` (propriétaire, migrations), `syndic_app` (API, soumis à RLS, sans DELETE), `syndic_platform` (console éditeur, BYPASSRLS).
- Le filtrage par copropriété (gestionnaire affecté, copropriétaire propriétaire du lot) est fait par l'API.
- Un jeton n'est accepté que sur le sous-domaine de sa société.
- `apps/api/test/etancheite.spec.ts` vérifie à chaque CI qu'aucune route ni requête SQL directe ne croise deux sociétés.

## Démarrer en local

```bash
pnpm install
docker compose -f docker-compose.dev.yml up -d
cp apps/api/.env.example apps/api/.env   # puis adapter les mots de passe (app-local, platform-local, owner-local)
pnpm build
cd apps/api && set -a && . ./.env && set +a
pnpm db:migrate && pnpm db:seed && pnpm start   # API sur :3001, documentation OpenAPI sur /docs
# Dans un autre terminal :
cd apps/web && API_URL=http://localhost:3001/v1 pnpm dev   # web sur :3000 (admin@demo.test / admin-demo-123)
```

## Tests

```bash
pnpm test   # vitest (@syndic/finance) + jest e2e (API sur une vraie base PostgreSQL)
```

Les tests de l'API attendent `DATABASE_URL`, `DATABASE_PLATFORM_URL`, `DATABASE_ADMIN_URL` et `JWT_SECRET`
vers une base de test dédiée (son schéma `public` est recréé à chaque lancement). Voir `.github/workflows/ci.yml`.

## Périmètre livré (lot 1 du MVP)

- Console éditeur : création et suspension des sociétés de gestion.
- Espace société : profil, marque, collaborateurs, rôles et affectations aux copropriétés.
- Référentiel : copropriétés (tous types), bâtiments / tranches, lots et tantièmes, personnes, propriété et indivision, mutations, import Excel des lots, propriétaires et soldes d'ouverture.
- Appels de fonds : brouillon avec répartition aux tantièmes ou montant par lot, émission en échéances (mensuelle à biennale ou ponctuelle), annulation, échelonnement libre d'un arriéré.
- Encaissements : chèque, espèces, virement, versement, carte ; imputation automatique ou manuelle, trop-perçu, reçu numéroté par copropriété et par année, contre-passation (jamais de suppression).
- Situation des paiements : par lot, par copropriété, export Excel des impayés, portail copropriétaire (`/v1/moi/situation`).

## Front web (lot 2)

- Connexion par cookie httpOnly, sélecteur d'espace si le compte a plusieurs sociétés.
- Copropriétés, lots et copropriétaires, import Excel avec retour ligne par ligne.
- Appels de fonds avec aperçu de la répartition calculé par `@syndic/finance` (le même calcul que l'API), émission, annulation.
- Situation des paiements : indicateurs, ancienneté, lots triés par retard, export Excel des impayés.
- Fiche lot : échéances, encaissements, saisie d'encaissement, contre-passation, assistant d'échelonnement de l'arriéré.
- Portail copropriétaire web : solde, prochaine échéance, référence de virement, reçus.
- Bascule français / arabe (mise en page RTL), montants au format marocain (12 345,67 MAD).

## Application mobile (lot 3)

Portail copropriétaire Expo : connexion (jeton dans le trousseau sécurisé), sélecteur d'espace, solde et prochaine
échéance, bouton Payer (référence de virement en attendant la passerelle de paiement), échéances et reçus,
plusieurs lots, bascule français / arabe en mise en page de droite à gauche.

```bash
cd apps/mobile
EXPO_PUBLIC_API_URL=http://<ip-du-poste>:3001/v1 pnpm start   # puis Expo Go ou un build de développement
```

Pour l'aperçu web (`pnpm web`), lancer l'API avec `CORS_ORIGINS=http://localhost:8081`.
