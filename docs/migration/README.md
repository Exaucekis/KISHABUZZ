# Migration de KISHA BUZZ : Vercel → Cloudflare Workers

Domaine basculé le 27/12/2026. Adresse principale : `https://www.kisha-buzz.com`
(`kisha-buzz.com` et `http://` y redirigent en 308, voir `worker.ts`).

## Architecture

| Élément | Avant | Maintenant |
|---|---|---|
| Application | Vercel | Worker `kishabuzz` (OpenNext), test : `kishabuzz-staging` |
| Fichiers | Vercel Blob | R2 `kishabuzz-media`, servis sous `/media/<clé>` |
| Tâches planifiées | Vercel Cron | Crons du Worker (5 h 00 et 5 h 15 UTC) |
| DNS | Vercel | Cloudflare |
| Base de données | Prisma Postgres | inchangée |
| Réception des e-mails | Hostinger | Cloudflare Email Routing (redirection) |
| Envoi des e-mails du site | non configuré pour ce domaine | Resend |
| Registraire | Vercel | inchangé |

**Attention :** le Worker de test utilise la vraie base de données.

## Copies de pages

Le plan gratuit limite le CPU à 10 ms par requête, moins qu'un rendu complet.
Les visiteurs sans session reçoivent donc une copie stockée dans R2
(`src/worker/page-cache.ts`) :

- fraîche pendant 2 minutes, puis renouvelée en arrière-plan pendant 1 heure au plus ;
- une modification faite dans l'administration peut donc tarder à apparaître ;
- chaque publication du Worker repart de copies neuves ;
- les personnes connectées ne passent jamais par les copies.

## Publier

```bash
npm run cf:build
npm run cf:deploy:staging
npm run cf:deploy
```

Les migrations de base ne sont pas lancées par la publication :
exécuter `npm run db:migrate` avant, si nécessaire.

Secrets (`wrangler secret put <NOM>`) : `DATABASE_URL`, `AUTH_SECRET`,
`CRON_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`. En local, ils vont dans `.dev.vars` (ignoré par git).

Le dépôt est déconnecté du projet Vercel depuis le 28/12/2026. `vercel.json` empêche
une publication en double s'il y était reconnecté un jour.

## Données

- 94 fichiers copiés vers R2, contrôlés par taille et empreinte MD5.
- 58 liens Vercel Blob remplacés en base le 28/12/2026 par `https://www.kisha-buzz.com/media/…`
  (45 adresses distinctes, toutes contrôlées avant l'enregistrement).
- Sauvegardes locales dans `backups/` (ignoré par git).

## DNS

- `www` et l'apex sont gérés par les domaines du Worker.
- Réception : MX et SPF de Cloudflare Email Routing depuis le 29/12/2026. Hostinger refusait
  les messages du domaine (« Relay access denied »).
- Envoi : Resend, expéditeur `contact@kisha-buzz.com`, enregistrements dans
  `kisha-buzz.com-resend.zone` (« DNS only »).
- `kisha-buzz.com.zone` est l'import initial : ses MX et son SPF Hostinger ne sont plus utilisés.

Si une adresse a été refusée une fois, Resend la bloque ensuite (« suppressed »).
La retirer dans https://resend.com/emails/suppressions.

## Reste à faire

- Configurer CinetPay (clé et identifiant de site).
- Transférer le domaine hors de Vercel (expiration : 18/08/2027).
