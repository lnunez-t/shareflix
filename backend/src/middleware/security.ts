import type { NextFunction, Request, Response } from "express";
import { rateLimit, type Options } from "express-rate-limit";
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

function limiter(windowMinutes: number, limit: number, extra: Partial<Options> = {}) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
    handler: (_req, _res, next) =>
      next(new HttpError(429, "TOO_MANY_REQUESTS", "Trop de requêtes, réessaie dans quelques minutes.")),
    ...extra,
  });
}

export const rateLimiters = {
  global: limiter(15, 1500),
  login: limiter(15, 10, { skipSuccessfulRequests: true }),
  register: limiter(60, 5),
  forgotPassword: limiter(60, 5),
  resetPassword: limiter(15, 10),
  refresh: limiter(15, 60),
  catalog: limiter(1, 120),
};
