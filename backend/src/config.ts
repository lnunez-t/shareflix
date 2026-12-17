import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  /** Adresse(s) du frontend, séparées par des virgules : la première sert aux liens des e-mails,
   *  toutes sont acceptées comme origine (ex. adresse Vercel + nom de domaine). */
  FRONTEND_URL: z
    .string()
    .transform((v) => v.split(",").map((u) => u.trim().replace(/\/+$/, "")).filter(Boolean))
    .pipe(z.array(z.url("FRONTEND_URL doit contenir des URL complètes (https://…)")).min(1)),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET doit faire au moins 32 caractères"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default("ShareFlix <no-reply@shareflix.local>"),
  /** Clé API v3 ou jeton de lecture v4 (« eyJ… ») de TMDB. */
  TMDB_API_KEY: z.string().optional(),
  /** Nombre de proxys de confiance devant l'API (pour récupérer la vraie IP client). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Domaine du cookie indicateur de session, à partager avec le frontend s'ils sont sur deux
   *  sous-domaines (ex. « .shareflix.fr »). Vide = domaine de l'API (suffit en local). */
  COOKIE_DOMAIN: z.string().optional(),
  /** Chemin sous lequel le navigateur voit l'API quand le frontend la relaie (ex. « /api » sur Vercel).
   *  Sert au chemin du cookie de refresh. Vide = API appelée directement (développement, Docker). */
  API_PUBLIC_PATH: z
    .string()
    .regex(/^(\/[A-Za-z0-9_-]+)*$/, "API_PUBLIC_PATH doit ressembler à « /api »")
    .default(""),
  /** Connexions PostgreSQL max par instance : 1 à 3 en serverless (Vercel + pooler Supabase). */
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
});

// Une variable définie mais vide (ex. `SMTP_PORT=`) est traitée comme absente.
const rawEnv = Object.fromEntries(
  Object.entries(process.env).filter(([, v]) => v !== undefined && v !== ""),
);
const parsed = envSchema.safeParse(rawEnv);
if (!parsed.success) {
  console.error("❌ Variables d'environnement invalides :");
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";
/** Origines autorisées (CORS + contrôle CSRF) et adresse publique principale du frontend. */
export const frontendOrigins = env.FRONTEND_URL.map((u) => new URL(u).origin);
export const frontendUrl = env.FRONTEND_URL[0]!;

export const authConfig = {
  /** Durée de vie de l'access token (JWT) : courte, il n'est pas révocable. */
  accessTokenTtlSeconds: 15 * 60,
  /** Durée de vie d'un refresh token (rotation à chaque usage). */
  refreshTokenTtlSeconds: 7 * 24 * 60 * 60,
  /** Durée de validité d'un lien de réinitialisation. */
  resetTokenTtlSeconds: 30 * 60,
  /** Durée de validité d'un lien de confirmation d'adresse e-mail. */
  verifyEmailTokenTtlSeconds: 24 * 60 * 60,
  /** Un mot de passe expire au bout de N jours et doit être changé. */
  passwordMaxAgeDays: 90,
  /** Les N derniers mots de passe ne peuvent pas être réutilisés. */
  passwordHistorySize: 5,
  /** Verrouillage du compte après N échecs consécutifs… */
  maxFailedLogins: 5,
  /** … pendant cette durée. */
  lockDurationSeconds: 15 * 60,
  cookies: {
    access: "sf_access",
    refresh: "sf_refresh",
    /** Simple indicateur « connecté » lu par le proxy Next pour rediriger avant l'affichage.
     *  Ne donne aucun droit : c'est toujours l'API qui vérifie la session. */
    session: "sf_session",
  },
} as const;
