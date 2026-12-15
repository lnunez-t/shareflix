import type { NotificationType } from "../generated/prisma/client.js";
import { publish } from "./events.js";
import { prisma } from "./prisma.js";

/** Crée une notification pour chaque destinataire (sauf l'auteur de l'action). */
export async function notify(
  recipients: string[],
  data: { actorId: string; type: NotificationType; groupId?: string; mediaId?: string; listId?: string },
) {
  const userIds = [...new Set(recipients)].filter((id) => id !== data.actorId);
  if (!userIds.length) return;
  await prisma.notification.createMany({
    data: userIds.map((userId) => ({ userId, ...data })),
  });
  publish(userIds, { type: "notification" });
}

/** Membres des groupes dont fait partie l'utilisateur. */
export async function groupMateIds(userId: string, groupId?: string): Promise<string[]> {
  const rows = await prisma.groupMember.findMany({
    where: groupId
      ? { groupId }
      : { group: { members: { some: { userId } } } },
    select: { userId: true },
  });
  return [...new Set(rows.map((r) => r.userId))];
}
