import argon2 from "argon2";
import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { authConfig, env } from "../config.js";

// ---------- Mots de passe (Argon2id, paramètres OWASP) ----------

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
  raw: false,
} as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

// Hash factice : on vérifie contre lui quand l'utilisateur n'existe pas,
// pour que le temps de réponse ne révèle pas si un e-mail est inscrit.
let dummyHashPromise: Promise<string> | undefined;
export async function verifyAgainstDummy(password: string): Promise<void> {
  dummyHashPromise ??= hashPassword(randomBytes(32).toString("hex"));
  await verifyPassword(await dummyHashPromise, password);
}

// ---------- Tokens opaques (refresh, reset) ----------

/** Token aléatoire de 256 bits, encodé base64url. Seul son hash est stocké en base. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

// ---------- Access token (JWT) ----------

export type AccessTokenPayload = { sub: string; ver: number; iat: number; exp: number };

export function signAccessToken(userId: string, tokenVersion: number): string {
  return jwt.sign({ ver: tokenVersion }, env.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    subject: userId,
    expiresIn: authConfig.accessTokenTtlSeconds,
    issuer: "shareflix-api",
    audience: "shareflix-web",
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload | null {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
      issuer: "shareflix-api",
      audience: "shareflix-web",
    });
    if (typeof payload === "string" || !payload.sub || !payload.iat || !payload.exp) return null;
    if (typeof payload.ver !== "number") return null;
    return { sub: payload.sub, ver: payload.ver, iat: payload.iat, exp: payload.exp };
  } catch {
    return null;
  }
}
