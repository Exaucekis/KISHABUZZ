# KISHA BUZZ

Plateforme média professionnelle — chroniques, publications, portfolio et **Arena Culture**.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4
- Prisma + **PostgreSQL** (Prisma Postgres en production)
- Auth.js (NextAuth v5) pour le back-office
- Zod pour la validation

## Démarrage local

### 1. Variables d’environnement

```bash
cp .env.example .env
```

### 2. PostgreSQL local (Docker)

```bash
docker compose up -d
```

Dans `.env` :

```env
DATABASE_URL="postgresql://kishabuzz:kishabuzz@localhost:5432/kishabuzz?schema=public"
DIRECT_URL="postgresql://kishabuzz:kishabuzz@localhost:5432/kishabuzz?schema=public"
AUTH_SECRET="un-secret-local"
AUTH_URL="http://localhost:3000"
AUTH_TRUST_HOST="true"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
```

### 3. Installer, migrer, seed

```bash
npm install
npx prisma migrate deploy
npm run db:seed
# optionnel : albums / vidéo
npx tsx prisma/seed-terminusboy.ts
npx tsx prisma/seed-arena-albums.ts
npx tsx prisma/seed-kishabuzz-video.ts
npx tsx prisma/seed-gaz-mawete-album.ts
npx tsx prisma/seed-innoss-b-album.ts
npm run dev
```

- Site : http://localhost:3000  
- Admin : http://localhost:3000/admin  

Identifiants seed : `ADMIN_EMAIL` / `ADMIN_PASSWORD` (voir `.env.example`).  
**Changez le mot de passe en production.**

---

## Déploiement (Cloudflare Workers)

```bash
npm run cf:build
npm run cf:deploy:staging   # version de test
npm run cf:deploy           # www.kisha-buzz.com
```

Les migrations de base se lancent à part : `npm run db:migrate`.
Architecture, secrets, DNS et données : [docs/migration/README.md](docs/migration/README.md).

---

## Contenu & admin

Aucun invité / partenaire inventé côté métier : gérez depuis `/admin` :

- Articles & chroniques
- Arena Culture (émissions, invités, albums photos, vidéos)
- Portfolio, partenaires, contact, paramètres

WhatsApp n’apparaît que si `whatsappEnabled` est activé.

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Dev local |
| `npm run build` | Build Next local (la production utilise `cf:build`) |
| `npm run start` | Serveur prod |
| `npm run db:setup` | Migrate + seed |
| `npm run db:seed` | Seed admin / contenus de base |
| `npm run db:studio` | Prisma Studio |

## Fichiers utiles

- `wrangler.jsonc`, `worker.ts` — config déploiement
- `docker-compose.yml` — Postgres local
- `prisma/migrations/` — schéma PostgreSQL
- `.env.example` — modèle des variables
