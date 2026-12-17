import { randomUUID } from "node:crypto";
import { authConfig } from "../config.js";
import {
  generateOpaqueToken,
  hashPassword,
  sha256,
  signAccessToken,
  verifyAgainstDummy,
  verifyPassword,
} from "../lib/crypto.js";
import { HttpError } from "../lib/errors.js";
import { avatarUrl } from "../lib/images.js";
import { sendPasswordChangedEmail, sendPasswordResetEmail, sendVerifyEmail } from "../lib/mailer.js";
import { checkPassword } from "../lib/passwordPolicy.js";
import { prisma } from "../lib/prisma.js";
import { isUsernameConflict, usernameTaken } from "../lib/username.js";

export type ClientMeta = { ip?: string; userAgent?: string };

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  passwordExpiresAt: Date;
  createdAt: Date;
};

export type Session = {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Fenêtre pendant laquelle un refresh token tout juste tourné n'est pas considéré comme volé
 *  (deux onglets qui rafraîchissent en même temps). */
const REFRESH_RACE_GRACE_MS = 10_000;
/** Délai minimum entre deux e-mails de réinitialisation pour un même compte. */
const RESET_EMAIL_COOLDOWN_MS = 60_000;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

type UserRecord = Omit<PublicUser, "avatarUrl" | "emailVerified"> & {
  avatarUpdatedAt: Date | null;
  emailVerifiedAt: Date | null;
};

function toPublicUser(u: UserRecord): PublicUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    username: u.username,
    avatarUrl: avatarUrl(u),
    emailVerified: u.emailVerifiedAt !== null,
    passwordExpiresAt: u.passwordExpiresAt,
    createdAt: u.createdAt,
  };
}

function newPasswordExpiry(from = new Date()) {
  return new Date(from.getTime() + authConfig.passwordMaxAgeDays * DAY_MS);
}

function assertPasswordPolicy(password: string, ctx: { email: string; name: string; username: string }) {
  const { valid, results } = checkPassword(password, ctx);
  if (!valid) {
    throw new HttpError(400, "WEAK_PASSWORD", "Le mot de passe ne respecte pas les règles de sécurité.", {
      failedRules: results.filter((r) => !r.ok).map((r) => r.id),
    });
  }
}

async function createSession(
  user: UserRecord & { tokenVersion: number },
  meta: ClientMeta, familyId: string = randomUUID()): Promise<Session> {
  const refreshToken = generateOpaqueToken();
  const now = new Date();
  await prisma.$transaction([
    // Minimisation des données : les sessions expirées (et l'IP / l'appareil qu'elles contiennent)
    // ne servent plus à rien, on les efface à chaque nouvelle session de l'utilisateur.
    prisma.refreshToken.deleteMany({ where: { userId: user.id, expiresAt: { lt: now } } }),
    prisma.refreshToken.create({
      data: {
        tokenHash: sha256(refreshToken),
        userId: user.id,
        familyId,
        expiresAt: new Date(now.getTime() + authConfig.refreshTokenTtlSeconds * 1000),
        ip: meta.ip,
        userAgent: meta.userAgent?.slice(0, 255),
      },
    }),
  ]);
  return { user: toPublicUser(user), accessToken: signAccessToken(user.id, user.tokenVersion), refreshToken };
}

async function createResetToken(userId: string): Promise<string> {
  const token = generateOpaqueToken();
  await prisma.$transaction([
    // Un seul lien actif à la fois : les précédents sont invalidés.
    prisma.passwordResetToken.deleteMany({ where: { userId, usedAt: null } }),
    prisma.passwordResetToken.create({
      data: {
        tokenHash: sha256(token),
        userId,
        expiresAt: new Date(Date.now() + authConfig.resetTokenTtlSeconds * 1000),
      },
    }),
  ]);
  return token;
}

// ---------------------------------------------------------------------------

export async function register(
  input: { name: string; username: string; email: string; password: string },
  meta: ClientMeta,
): Promise<Session> {
  const email = normalizeEmail(input.email);
  const name = input.name.trim();
  const username = input.username; // déjà normalisé par usernameSchema
  assertPasswordPolicy(input.password, { email, name, username });

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new HttpError(409, "EMAIL_TAKEN", "Un compte existe déjà avec cette adresse e-mail.");
  }
  if (await prisma.user.findUnique({ where: { username }, select: { id: true } })) throw usernameTaken();

  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.user.create({
      data: {
        email,
        name,
        username,
        passwordHash,
        passwordExpiresAt: newPasswordExpiry(),
        passwordHistory: { create: { passwordHash } },
      },
    });
    await sendVerificationLink(user);
    return createSession(user, meta);
  } catch (err) {
    if (isUsernameConflict(err)) throw usernameTaken();
    throw err;
  }
}

export async function login(
  input: { email: string; password: string },
  meta: ClientMeta,
): Promise<Session> {
  const email = normalizeEmail(input.email);
  const user = await prisma.user.findUnique({ where: { email } });
  const invalid = new HttpError(401, "INVALID_CREDENTIALS", "E-mail ou mot de passe incorrect.");

  if (!user) {
    await verifyAgainstDummy(input.password);
    throw invalid;
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    const retryAfter = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000);
    throw new HttpError(423, "ACCOUNT_LOCKED", "Trop de tentatives. Compte temporairement verrouillé.", {
      retryAfter,
    });
  }

  const ok = await verifyPassword(user.passwordHash, input.password);
  if (!ok) {
    const attempts = user.failedLoginAttempts + 1;
    if (attempts >= authConfig.maxFailedLogins) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: new Date(now.getTime() + authConfig.lockDurationSeconds * 1000),
        },
      });
      throw new HttpError(423, "ACCOUNT_LOCKED", "Trop de tentatives. Compte temporairement verrouillé.", {
        retryAfter: authConfig.lockDurationSeconds,
      });
    }
    await prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: attempts } });
    throw invalid;
  }

  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  if (user.passwordExpiresAt <= now) {
    // Identifiants corrects mais mot de passe périmé : pas de session, on fournit
    // directement un token de réinitialisation à usage unique pour forcer le changement.
    const resetToken = await createResetToken(user.id);
    throw new HttpError(403, "PASSWORD_EXPIRED", "Ton mot de passe a expiré, choisis-en un nouveau.", {
      resetToken,
    });
  }

  return createSession(user, meta);
}

export async function refresh(rawToken: string, meta: ClientMeta): Promise<Session> {
  const unauthorized = new HttpError(401, "INVALID_REFRESH_TOKEN", "Session expirée, reconnecte-toi.");
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: sha256(rawToken) },
    include: { user: true },
  });
  if (!stored) throw unauthorized;

  const now = new Date();
  if (stored.revokedAt) {
    // Token tout juste tourné (course entre onglets) : pas de nouvelle session, mais pas d'alerte.
    if (stored.rotatedAt && now.getTime() - stored.rotatedAt.getTime() < REFRESH_RACE_GRACE_MS) {
      throw new HttpError(409, "REFRESH_RACE", "Session déjà rafraîchie.");
    }
    // Réutilisation d'un token déjà tourné : vol probable → on coupe toute la famille.
    await prisma.refreshToken.updateMany({
      where: { familyId: stored.familyId, revokedAt: null },
      data: { revokedAt: now },
    });
    throw unauthorized;
  }
  if (stored.expiresAt <= now) throw unauthorized;

  // Rotation atomique : si deux requêtes arrivent en même temps, une seule gagne.
  const { count } = await prisma.refreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: now, rotatedAt: now },
  });
  if (count !== 1) throw new HttpError(409, "REFRESH_RACE", "Session déjà rafraîchie.");

  if (stored.user.passwordExpiresAt <= now) {
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    throw new HttpError(403, "PASSWORD_EXPIRED", "Ton mot de passe a expiré, reconnecte-toi pour le changer.");
  }

  return createSession(stored.user, meta, stored.familyId);
}

export async function logout(rawToken: string | undefined) {
  if (!rawToken) return;
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(rawToken) } });
  if (!stored) return;
  await prisma.refreshToken.updateMany({
    where: { familyId: stored.familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Non authentifié.");
  return toPublicUser(user);
}

export async function forgotPassword(rawEmail: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return; // Réponse identique côté route : pas d'énumération de comptes.

  const recent = await prisma.passwordResetToken.findFirst({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESET_EMAIL_COOLDOWN_MS) } },
  });
  if (recent) return;

  const token = await createResetToken(user.id);
  // Envoi non attendu : le temps de réponse ne dépend pas de l'existence du compte.
  sendPasswordResetEmail(user.email, user.name, token).catch((err) =>
    console.error("Échec d'envoi de l'e-mail de réinitialisation", err),
  );
}

async function findValidResetToken(rawToken: string) {
  const stored = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: sha256(rawToken) },
    include: { user: true },
  });
  if (!stored || stored.usedAt || stored.expiresAt <= new Date()) {
    throw new HttpError(400, "INVALID_RESET_TOKEN", "Ce lien est invalide ou a expiré. Fais une nouvelle demande.");
  }
  return stored;
}

export async function checkResetToken(rawToken: string) {
  const stored = await findValidResetToken(rawToken);
  return { expiresAt: stored.expiresAt };
}

type UserRow = { id: string; email: string; name: string; username: string; passwordHash: string };
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Vérifie la politique + l'historique, puis renvoie le nouveau hash. */
async function prepareNewPassword(user: UserRow, newPassword: string): Promise<string> {
  assertPasswordPolicy(newPassword, { email: user.email, name: user.name, username: user.username });
  const history = await prisma.passwordHistory.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: authConfig.passwordHistorySize,
  });
  for (const h of [{ passwordHash: user.passwordHash }, ...history]) {
    if (await verifyPassword(h.passwordHash, newPassword)) {
      throw new HttpError(
        400,
        "PASSWORD_REUSED",
        `Tu ne peux pas réutiliser l'un de tes ${authConfig.passwordHistorySize} derniers mots de passe.`,
      );
    }
  }
  return hashPassword(newPassword);
}

/** Enregistre le nouveau mot de passe et coupe toutes les sessions existantes. */
async function applyNewPassword(tx: Tx, userId: string, passwordHash: string, now: Date) {
  await tx.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      passwordChangedAt: now,
      tokenVersion: { increment: 1 },
      passwordExpiresAt: newPasswordExpiry(now),
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });
  await tx.passwordHistory.create({ data: { userId, passwordHash } });
  const keep = await tx.passwordHistory.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: authConfig.passwordHistorySize,
    select: { id: true },
  });
  await tx.passwordHistory.deleteMany({ where: { userId, id: { notIn: keep.map((k) => k.id) } } });
  // Déconnexion de toutes les sessions et invalidation des liens de réinitialisation.
  await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  await tx.passwordResetToken.deleteMany({ where: { userId, usedAt: null } });
}

export async function resetPassword(rawToken: string, newPassword: string): Promise<void> {
  const stored = await findValidResetToken(rawToken);
  const user = stored.user;
  const passwordHash = await prepareNewPassword(user, newPassword);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.passwordResetToken.updateMany({
      where: { id: stored.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (count !== 1) {
      throw new HttpError(400, "INVALID_RESET_TOKEN", "Ce lien est invalide ou a expiré. Fais une nouvelle demande.");
    }
    await applyNewPassword(tx, user.id, passwordHash, now);
  });

  sendPasswordChangedEmail(user.email, user.name).catch((err) =>
    console.error("Échec d'envoi de l'e-mail de confirmation", err),
  );
}

/** Changement depuis le profil : exige le mot de passe actuel, coupe les autres sessions,
 *  et renvoie une nouvelle session pour l'appareil courant. */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  meta: ClientMeta,
): Promise<Session> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Non authentifié.");
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    throw new HttpError(400, "WRONG_PASSWORD", "Mot de passe actuel incorrect.");
  }
  const passwordHash = await prepareNewPassword(user, newPassword);
  const now = new Date();
  await prisma.$transaction((tx) => applyNewPassword(tx, user.id, passwordHash, now));

  sendPasswordChangedEmail(user.email, user.name).catch((err) =>
    console.error("Échec d'envoi de l'e-mail de confirmation", err),
  );
  const fresh = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return createSession(fresh, meta);
}

// ---------------------------------------------------------------------------
// Confirmation de l'adresse e-mail
// ---------------------------------------------------------------------------

async function sendVerificationLink(user: { id: string; email: string; name: string }) {
  const token = generateOpaqueToken();
  await prisma.$transaction([
    // Un seul lien actif : les précédents ne fonctionnent plus.
    prisma.emailVerificationToken.deleteMany({ where: { userId: user.id } }),
    prisma.emailVerificationToken.create({
      data: {
        tokenHash: sha256(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + authConfig.verifyEmailTokenTtlSeconds * 1000),
      },
    }),
  ]);
  sendVerifyEmail(user.email, user.name, token).catch((err) =>
    console.error("Échec d'envoi de l'e-mail de confirmation d'adresse", err),
  );
}

/** Renvoie un lien (au plus un par minute) si l'adresse n'est pas encore confirmée. */
export async function resendVerification(userId: string): Promise<{ alreadyVerified: boolean }> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Non authentifié.");
  if (user.emailVerifiedAt) return { alreadyVerified: true };
  const recent = await prisma.emailVerificationToken.findFirst({
    where: { userId, createdAt: { gt: new Date(Date.now() - RESET_EMAIL_COOLDOWN_MS) } },
  });
  if (recent) throw new HttpError(429, "TOO_SOON", "Un lien vient d'être envoyé, patiente une minute.");
  await sendVerificationLink(user);
  return { alreadyVerified: false };
}

/** Le lien peut être ouvert sur un autre appareil : pas besoin d'être connecté. */
export async function verifyEmail(rawToken: string): Promise<void> {
  const now = new Date();
  const stored = await prisma.emailVerificationToken.findUnique({ where: { tokenHash: sha256(rawToken) } });
  if (!stored || stored.expiresAt <= now) {
    throw new HttpError(400, "INVALID_VERIFY_TOKEN", "Ce lien est invalide ou a expiré. Demande-en un nouveau depuis l'app.");
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: stored.userId }, data: { emailVerifiedAt: now } }),
    prisma.emailVerificationToken.deleteMany({ where: { userId: stored.userId } }),
  ]);
}
