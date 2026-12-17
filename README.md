# ShareFlix

L'app pour choisir quoi regarder, ensemble.

- `frontend/` — Next.js 16 + Tailwind 4 (port 3001)
- `backend/` — Express 5 + TypeScript + Prisma 7 + PostgreSQL (port 4000)

## Démarrage en local

```bash
# 1. Base de données (au choix)
docker compose up -d            # Postgres + Mailpit (http://localhost:8025)
# … ou un Postgres local avec un utilisateur/une base « shareflix »

# 2. Backend
cd backend
cp ../.env.example .env         # puis remplir JWT_ACCESS_SECRET (voir le commentaire)
npm install
npx prisma migrate dev          # crée les tables
npm run dev

# 3. Frontend
cd ../frontend
echo 'NEXT_PUBLIC_API_URL="http://localhost:4000"' > .env.local
npm install
npm run dev                     # http://localhost:3001
```

**Catalogue de films** : créer une clé gratuite sur https://www.themoviedb.org/settings/api et la mettre
dans `backend/.env` (`TMDB_API_KEY=` — clé v3 ou jeton de lecture v4). Sans elle, recherche et fiches renvoient une erreur 503.

Sans SMTP configuré, les e-mails (lien de réinitialisation) s'affichent dans la console du backend.

Tests backend (base `shareflix_test` requise) : `cd backend && npm test`
Tests frontend (Vitest + Testing Library, sans serveur) : `cd frontend && npm test`

## Déploiement avec Docker

Chaque partie a son `Dockerfile` (multi-étapes, utilisateur non root, healthcheck) :

- `backend/` : cible `runtime` (dépendances de production + `dist/`) et cible `migrate` (`prisma migrate deploy`) ;
- `frontend/` : serveur Next autonome (`output: "standalone"`). `NEXT_PUBLIC_API_URL` est intégrée **au build**
  (argument `--build-arg`).

Pour lancer l'application complète en local (Postgres, Mailpit, migrations, API, frontend) :

```bash
cat > .env <<'ENV'
JWT_ACCESS_SECRET=<48 octets aléatoires, voir .env.example>
TMDB_API_KEY=<clé TMDB>
ENV
docker compose --profile app up -d --build   # http://localhost:3001, e-mails sur http://localhost:8025
```

Sans `--profile app`, `docker compose up -d` ne lance que Postgres et Mailpit (développement).
En production, placer l'API et le frontend derrière un reverse proxy HTTPS, renseigner `FRONTEND_URL`,
`NEXT_PUBLIC_API_URL`, `TRUST_PROXY`, un vrai SMTP, et `COOKIE_DOMAIN` si les deux sont sur des sous-domaines.

## Déploiement sur Vercel + Supabase

Deux projets Vercel, une base Supabase. Le frontend relaie l'API sous `/api` : le navigateur ne voit qu'une
seule adresse, les cookies de session fonctionnent donc sans nom de domaine.

### 1. Base de données (Supabase)

1. Créer un projet Supabase, puis dans **Connect** récupérer deux chaînes de connexion :
   - **Transaction pooler** (port 6543) → `DATABASE_URL` de l'API ;
   - **Session pooler** (port 5432) → `DIRECT_URL`, pour les migrations.
2. Créer les tables depuis ton ordinateur :
   ```bash
   cd backend
   DATABASE_URL="<session pooler>" DIRECT_URL="<session pooler>" npx prisma migrate deploy
   ```
   À refaire à chaque nouvelle migration, avant de déployer l'API.

### 2. API (projet Vercel « shareflix-api »)

- Importer le dépôt GitHub, **Root Directory = `backend`**. `backend/vercel.json` règle le reste
  (build TypeScript + Prisma, une fonction `api/index.js` pour toutes les routes).
- Variables d'environnement :

  | Variable | Valeur |
  |---|---|
  | `NODE_ENV` | `production` |
  | `DATABASE_URL` | chaîne **Transaction pooler** de Supabase |
  | `DB_POOL_MAX` | `1` |
  | `FRONTEND_URL` | `https://<projet-front>.vercel.app` : adresse principale du site (Domains). Plusieurs adresses possibles, séparées par des virgules |
  | `API_PUBLIC_PATH` | `/api` |
  | `JWT_ACCESS_SECRET` | 48 octets aléatoires (voir `.env.example`) |
  | `TMDB_API_KEY` | clé TMDB |
  | `TRUST_PROXY` | `1` |
  | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | un vrai service d'envoi (Resend, Brevo…) : obligatoire en production |

- Vérifier : `https://<projet-api>.vercel.app/health` → `{"status":"ok"}`.

### 3. Frontend (projet Vercel « shareflix »)

- Importer le même dépôt, **Root Directory = `frontend`** (Next.js est détecté).
- Variables d'environnement (lues **au build** : redéployer après un changement) :

  | Variable | Valeur |
  |---|---|
  | `NEXT_PUBLIC_API_URL` | `/api` |
  | `API_PROXY_TARGET` | `https://<projet-api>.vercel.app` |
  | `NEXT_PUBLIC_REALTIME` | `poll` |
  | `NEXT_PUBLIC_CONTACT_EMAIL` | adresse affichée sur la page `/confidentialite` (facultatif) |

Les deux `vercel.json` fixent la région des fonctions à **`dub1` (Dublin)**, à côté de la base Supabase
(`eu-west-1`) : moins de latence, et les données restent dans l'Union européenne. Vérifiable dans
Vercel → projet → Settings → Functions → Function Region.

### Limites de cet hébergement

- **Notifications** : pas de flux temps réel (une fonction Vercel est coupée au bout de 300 s et chaque requête
  peut arriver sur une instance différente). En mode `poll`, la pastille se met à jour toutes les 30 s.
- **Limitation de débit** : gardée en mémoire, donc propre à chaque instance (moins stricte).
  Le verrouillage d'un compte après 5 échecs de connexion, lui, est en base et reste efficace.
  Sur Vercel, l'IP du visiteur est lue dans les en-têtes posés par Vercel (`x-vercel-forwarded-for`,
  `x-real-ip`). Connexion et mot de passe oublié sont comptés **par IP et par compte**, pour qu'une même
  IP partagée ne bloque pas tout le monde. Vérification : ouvrir `https://<site>/api/health/ip` depuis
  deux réseaux (wifi et 4G) ; les deux IP doivent être différentes. Les limites atteintes apparaissent
  dans les logs (« Limite … atteinte »).
- **Supabase Data API** : RLS est activé sur toutes les tables, sans policy (migration `enable_rls`),
  donc rien n'est lisible via l'API REST de Supabase. Toute nouvelle table doit l'activer dans sa migration.
- Deux adresses `*.vercel.app` distinctes ne partagent pas de cookies : toujours passer par `/api` du frontend.

## Sauvegardes

Le plan gratuit de Supabase ne fournit pas de sauvegarde téléchargeable. Pour en faire une (Postgres ≥ la
version du serveur requis : `brew install postgresql@17`) :

```bash
cd backend
BACKUP_DATABASE_URL="postgresql://postgres.<ref>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres" npm run db:backup
```

- URL du **session pooler** (port 5432) **sans le mot de passe** : il est demandé au lancement, sans s'afficher.
- Le fichier arrive dans `backend/backups/` (ignoré par git, lisible par toi seule) : il contient les données
  personnelles des utilisateurs, ne le partage pas. La page de confidentialité annonce **30 jours de
  conservation au plus** : supprime les plus anciens.
- Restauration (⚠️ remplace les données existantes) :
  `pg_restore --clean --if-exists --no-owner --no-privileges -d "<url avec mot de passe>" backend/backups/<fichier>.dump`

## Confidentialité

La page publique `/confidentialite` (liée depuis l'inscription, l'accueil et les paramètres) décrit les données
collectées, les hébergeurs, les durées de conservation, les droits RGPD, les conditions d'utilisation et
l'attribution TMDB. **À mettre à jour** si l'app collecte de nouvelles données ou change d'hébergeur.
Les sessions expirées (avec leur IP) sont effacées à chaque nouvelle connexion de l'utilisateur.

## Fonctionnalités

| Écran | Route | API |
|---|---|---|
| Accueil (groupes, « À regarder ensemble ») | `/home` | `GET /me/home` |
| Recherche, tendances, genres | `/search` | `GET /catalog/trending · search · genres · discover` |
| Fiche film / série | `/movie/movie-123` ou `tv-123` | `GET /catalog/:type/:id`, `PUT …/watched`, `PUT/DELETE …/review` |
| Groupes, création, invitation, photo | `/groups`, `/groups/join?code=…` | `GET/POST /groups`, `POST /groups/join`, `GET/PUT/DELETE /groups/:id/photo` |
| Groupe : propositions et likes | `/groups/:id` | `…/proposals`, `PUT …/proposals/:pid/like` |
| Mes listes / listes suivies | `/lists`, `/lists/:id` | `/lists`, `/lists/:id/items`, `/lists/:id/follow` |
| Notifications (temps réel, pagination) | `/notifications` | `GET /me/notifications?cursor=…`, `POST /me/notifications/read`, `GET /me/events` (SSE) |
| Profil (photo, pseudo), paramètres | `/profile`, `/profile/settings` | `GET/PATCH /me/profile`, `PUT/DELETE /me/avatar`, `POST /auth/change-password` |
| Profil d'un membre | `/users/:id` | `GET /users/:id` |

Pseudo : unique, 3–20 caractères (`a-z`, `0-9`, `_`), choisi à l'inscription et modifiable depuis le profil.
Photos (profil et groupe) : recadrées en 512×512 et ré-encodées dans le navigateur (métadonnées EXIF retirées),
envoyées en JSON (data URL), stockées en base ; le serveur n'accepte que JPEG/PNG/WebP (vérifiés sur les octets),
512 Ko maximum. Une photo de profil n'est visible que par soi et les membres d'un groupe commun, une photo de groupe
que par ses membres ; seul le créateur du groupe la change. Les visiteurs déjà connectés sont redirigés de
l'accueil et de l'inscription vers `/home`.

Règles d'accès : un groupe n'est visible que par ses membres (404 sinon) ; seul le créateur renomme, supprime,
retire un membre ou régénère le code ; une liste privée n'est visible que par son propriétaire ; le profil d'un
utilisateur n'est visible que si l'on partage un groupe ; les e-mails ne sont jamais exposés aux autres membres ;
les titres sont toujours récupérés depuis TMDB côté serveur (jamais pris tels quels du client).

## Authentification

| Élément | Choix |
|---|---|
| Hachage | Argon2id (19 MiB, t=2) |
| Session | Access token JWT 15 min + refresh token opaque 7 j, en cookies `httpOnly`, `SameSite=Strict`, `Secure` en prod |
| Refresh | Rotation à chaque usage ; rejouer un ancien token révoque toute la session (détection de vol) |
| Révocation | `tokenVersion` dans le JWT : un changement de mot de passe invalide immédiatement tous les access tokens |
| Confirmation de l'e-mail | Lien envoyé à l'inscription (256 bits, haché, 24 h, usage unique, renvoi limité à 1/min) ; le compte reste utilisable, un bandeau le rappelle |
| Lien de réinitialisation | 256 bits aléatoires, stocké haché (SHA-256), valable 30 min, usage unique, un seul lien actif |
| Expiration du mot de passe | 90 jours ; à la connexion suivante, l'utilisateur est redirigé vers le choix d'un nouveau mot de passe |
| Politique de mot de passe | 12–128 caractères, minuscule, majuscule, chiffre, caractère spécial, pas d'espace en bord, pas 3 caractères identiques à la suite, pas de mot de passe courant, ni nom ni e-mail, pas l'un des 5 derniers |
| Brute force | Verrouillage 15 min après 5 échecs + rate limiting par IP |
| Énumération de comptes | Même réponse (et même temps de calcul) pour e-mail inconnu / mauvais mot de passe ; « mot de passe oublié » répond toujours pareil |
| CSRF | Cookies `SameSite=Strict` + vérification de l'`Origin` + JSON obligatoire |
| Après réinitialisation | Toutes les sessions sont déconnectées et un e-mail de confirmation est envoyé |

La politique de mot de passe existe en deux copies identiques :
`backend/src/lib/passwordPolicy.ts` (fait foi) et `frontend/lib/passwordPolicy.ts` (affichage en direct).

## Temps réel

`GET /me/events` est un flux Server-Sent Events : il envoie le nombre de notifications non lues à l'ouverture
puis à chaque nouvelle notification. Il se ferme à l'expiration de l'access token ; le navigateur rafraîchit la
session et se reconnecte. Le bus d'événements est en mémoire : avec plusieurs instances de l'API, il faudra le
relayer (LISTEN/NOTIFY PostgreSQL ou Redis).
