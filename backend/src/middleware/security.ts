import type { NextFunction, Request, Response } from "express";
import { ipKeyGenerator, rateLimit, type Options } from "express-rate-limit";
import { env, frontendOrigins } from "../config.js";
import { HttpError } from "../lib/errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Protection CSRF en complément des cookies SameSite=Strict :
 * toute requête qui modifie l'état doit venir du frontend et être du JSON.
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get("origin");
  if (origin && !frontendOrigins.includes(origin)) {
    // Visible dans les logs (Vercel : Runtime Logs) pour corriger FRONTEND_URL.
    console.warn(`Origine refusée : ${origin} (autorisées : ${frontendOrigins.join(", ")})`);
    return next(new HttpError(403, "FORBIDDEN_ORIGIN", "Origine non autorisée."));
  }
  // Un corps (ou un Content-Type annoncé) doit être du JSON : un formulaire HTML ne peut pas en envoyer.
  const contentType = req.get("content-type");
  const hasBody = Number(req.get("content-length") ?? 0) > 0 || req.get("transfer-encoding") !== undefined;
  const isJson = contentType?.toLowerCase().split(";")[0]?.trim() === "application/json";
  if ((hasBody || contentType) && !isJson) {
    return next(new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "Content-Type application/json requis."));
  }
  next();
}

/**
 * Adresse IP du visiteur, pour la limitation de débit.
 *
 * Sur Vercel, l'IP vue par Express est celle de l'infrastructure de Vercel, la même pour tout le monde :
 * on lit donc les en-têtes que Vercel pose lui-même (et réécrit si le client les envoie). Hors Vercel,
 * ces en-têtes sont ignorés, sinon n'importe qui pourrait choisir son IP ; on s'en remet à req.ip
 * et au réglage TRUST_PROXY.
 */
const VERCEL_IP_HEADERS = ["x-vercel-forwarded-for", "x-real-ip"] as const;

export function clientIp(req: Request): { ip: string; source: string } {
  if (process.env.VERCEL === "1") {
    for (const header of VERCEL_IP_HEADERS) {
      const ip = req.get(header)?.split(",")[0]?.trim();
      if (ip) return { ip, source: header };
    }
  }
  return { ip: req.ip ?? "inconnue", source: "req.ip" };
}

// IPv6 : une personne dispose souvent de tout un bloc d'adresses, ipKeyGenerator les regroupe (/56).
const ipKey = (req: Request) => ipKeyGenerator(clientIp(req).ip);

// Connexion / mot de passe oublié : compteur par IP *et* par compte. Si plusieurs amis partagent la
// même IP (même wifi, ou IP mal transmise), les erreurs de l'un ne bloquent pas les autres. Le vrai
// rempart contre la force brute reste le verrouillage du compte après 5 échecs, stocké en base.
const ipAndEmailKey = (req: Request) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 254) : "";
  return `${ipKey(req)}|${email}`;
};

function limiter(name: string, windowMinutes: number, limit: number, extra: Partial<Options> = {}) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: ipKey,
    // L’IP est lue par clientIp() : l’avertissement sur X-Forwarded-For ne nous concerne pas.
    validate: { xForwardedForHeader: false },
    skip: () => env.NODE_ENV === "test",
    handler: (req, _res, next) => {
      // Visible dans les logs Vercel, pour ajuster les limites si de vrais utilisateurs sont gênés.
      console.warn(`Limite « ${name} » atteinte (${req.method} ${req.path}, IP lue via ${clientIp(req).source})`);
      next(new HttpError(429, "TOO_MANY_REQUESTS", "Trop de requêtes, réessaie dans quelques minutes."));
    },
    ...extra,
  });
}

// Mémoire propre à chaque instance (Vercel en lance et en recycle plusieurs) : ces limites freinent
// les abus grossiers, elles ne sont pas une barrière exacte.
export const rateLimiters = {
  global: limiter("globale", 15, 3000),
  login: limiter("connexion", 15, 10, { skipSuccessfulRequests: true, keyGenerator: ipAndEmailKey }),
  register: limiter("inscription", 60, 20),
  forgotPassword: limiter("mot de passe oublié", 60, 5, { keyGenerator: ipAndEmailKey }),
  resetPassword: limiter("action sensible", 15, 30),
  refresh: limiter("rafraîchissement", 15, 300),
  // Routes réservées aux connectés : compteur par utilisateur, pas par IP.
  catalog: limiter("catalogue", 1, 120, { keyGenerator: (req) => req.userId ?? ipKey(req) }),
};
