import type { NextFunction, Request, Response } from "express";
import { authConfig } from "../config.js";
import { verifyAccessToken } from "../lib/crypto.js";
import { HttpError } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";

declare module "express-serve-static-core" {
  interface Request {
    userId?: string;
    /** Expiration de l'access token (secondes depuis l'epoch). */
    tokenExp?: number;
  }
}

/** Exige un access token valide (cookie httpOnly) dont la version correspond à celle du compte. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[authConfig.cookies.access];
  const payload = typeof token === "string" ? verifyAccessToken(token) : null;
  if (!payload) return next(new HttpError(401, "UNAUTHENTICATED", "Non authentifié."));

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, tokenVersion: true },
  });
  if (!user || payload.ver !== user.tokenVersion) {
    return next(new HttpError(401, "UNAUTHENTICATED", "Non authentifié."));
  }

  req.userId = user.id;
  req.tokenExp = payload.exp;
  next();
}
