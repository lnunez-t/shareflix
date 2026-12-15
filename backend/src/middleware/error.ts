import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../lib/errors.js";

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, "NOT_FOUND", "Ressource introuvable."));
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    if (err.status === 423 && typeof err.details?.retryAfter === "number") {
      res.set("Retry-After", String(err.details.retryAfter));
    }
    return res.status(err.status).json({ error: { code: err.code, message: err.message, ...err.details } });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Données invalides.",
        fields: Object.fromEntries(err.issues.map((i) => [i.path.join("."), i.message])),
      },
    });
  }
  // JSON mal formé envoyé par le client
  if (err instanceof SyntaxError && "status" in err && err.status === 400) {
    return res.status(400).json({ error: { code: "INVALID_JSON", message: "JSON invalide." } });
  }
  if (typeof err === "object" && err && "type" in err && err.type === "entity.too.large") {
    return res.status(413).json({ error: { code: "PAYLOAD_TOO_LARGE", message: "Requête trop volumineuse." } });
  }
  console.error(err);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Erreur interne." } });
}
