import { verifyPassword } from "../lib/crypto.js";
import { HttpError } from "../lib/errors.js";
import { sendAccountDeletedEmail } from "../lib/mailer.js";
import { prisma } from "../lib/prisma.js";
import { leaveGroup } from "../routes/groups.routes.js";

const media = { select: { mediaType: true, tmdbId: true, title: true, year: true } } as const;

/**
 * Toutes les données personnelles d'un compte (droit d'accès et de portabilité, RGPD art. 15 et 20).
 * Jamais de secret : ni hash de mot de passe, ni token.
 */
export async function exportData(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      username: true,
      name: true,
      bio: true,
      createdAt: true,
      updatedAt: true,
      passwordChangedAt: true,
      passwordExpiresAt: true,
      avatar: { select: { mimeType: true, data: true } },
      memberships: { select: { role: true, joinedAt: true, group: { select: { id: true, name: true } } } },
      proposals: { select: { createdAt: true, status: true, watchedAt: true, group: { select: { name: true } }, media } },
      votes: { select: { createdAt: true, proposal: { select: { group: { select: { name: true } }, media } } } },
      lists: {
        select: { id: true, name: true, isPublic: true, createdAt: true, items: { select: { addedAt: true, media } } },
      },
      followedLists: { select: { createdAt: true, list: { select: { id: true, name: true } } } },
      watched: { select: { watchedAt: true, media } },
      reviews: { select: { rating: true, comment: true, createdAt: true, updatedAt: true, media } },
      notifications: {
        select: { type: true, read: true, createdAt: true, actor: { select: { username: true } }, group: { select: { name: true } }, media },
      },
      refreshTokens: {
        where: { revokedAt: null, expiresAt: { gt: new Date() } },
        select: { createdAt: true, expiresAt: true, ip: true, userAgent: true },
      },
    },
  });
  const { avatar, refreshTokens, votes, ...data } = user;
  return {
    exportedAt: new Date(),
    format: "shareflix-export/1",
    ...data,
    avatar: avatar ? `data:${avatar.mimeType};base64,${Buffer.from(avatar.data).toString("base64")}` : null,
    likes: votes,
    activeSessions: refreshTokens,
  };
}

/** Suppression définitive du compte et de tout ce qui lui est rattaché (RGPD art. 17). */
export async function deleteAccount(userId: string, password: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(401, "UNAUTHENTICATED", "Non authentifié.");
  if (!(await verifyPassword(user.passwordHash, password))) {
    throw new HttpError(400, "WRONG_PASSWORD", "Mot de passe incorrect.");
  }

  await prisma.$transaction(async (tx) => {
    // Les groupes ne doivent pas rester sans propriétaire : on les quitte un par un.
    const memberships = await tx.groupMember.findMany({ where: { userId }, select: { groupId: true, role: true } });
    for (const m of memberships) await leaveGroup(tx, m.groupId, userId, m.role);
    // Le reste (listes, votes, avis, notifications, sessions, photo…) part en cascade.
    await tx.user.delete({ where: { id: userId } });
  });

  sendAccountDeletedEmail(user.email, user.name).catch((err) =>
    console.error("Échec d'envoi de l'e-mail de suppression de compte", err),
  );
}
