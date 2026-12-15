import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/errors.js";
import { avatarUrl, parseImage, sendImage } from "../lib/images.js";
import { mediaDto, publicUserSelect, userDto } from "../lib/media.js";
import { idParam } from "../lib/params.js";
import { prisma } from "../lib/prisma.js";
import { isUsernameConflict, usernameSchema, usernameTaken } from "../lib/username.js";
import { requireAuth } from "../middleware/auth.js";
import { rateLimiters } from "../middleware/security.js";
import * as account from "../services/account.service.js";
import { clearSessionCookies } from "./auth.routes.js";
import { listMyGroups, proposalDto, proposalInclude, sortByScore } from "./groups.routes.js";

export const meRouter = Router();
export const usersRouter = Router();
meRouter.use(requireAuth);
usersRouter.use(requireAuth);

async function stats(userId: string) {
  const [lists, movies, shows, reviews] = await Promise.all([
    prisma.list.count({ where: { ownerId: userId } }),
    prisma.watched.count({ where: { userId, media: { mediaType: "movie" } } }),
    prisma.watched.count({ where: { userId, media: { mediaType: "tv" } } }),
    prisma.review.count({ where: { userId } }),
  ]);
  return { lists, moviesWatched: movies, showsWatched: shows, reviews };
}

async function recentActivity(userId: string) {
  const watched = await prisma.watched.findMany({
    where: { userId },
    include: { media: true },
    orderBy: { watchedAt: "desc" },
    take: 12,
  });
  return watched.map((w) => ({ watchedAt: w.watchedAt, media: mediaDto(w.media) }));
}

// ---------- Accueil ----------

meRouter.get("/home", async (req, res) => {
  const userId = req.userId!;
  const [groups, proposals, unread] = await Promise.all([
    listMyGroups(userId),
    prisma.proposal.findMany({
      where: { status: "TO_WATCH", group: { members: { some: { userId } } } },
      include: { ...proposalInclude, group: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.notification.count({ where: { userId, read: false } }),
  ]);
  const toWatch = sortByScore(
    proposals.map((p) => ({ ...proposalDto(p, userId), group: p.group })),
  ).slice(0, 10);
  res.json({ groups, toWatch, unreadNotifications: unread });
});

// ---------- Profil ----------

const profileSelect = {
  id: true,
  name: true,
  username: true,
  email: true,
  bio: true,
  avatarUpdatedAt: true,
  createdAt: true,
  passwordExpiresAt: true,
} as const;

function profileDto({ avatarUpdatedAt, ...u }: { id: string; avatarUpdatedAt: Date | null } & Record<string, unknown>) {
  return { ...u, avatarUrl: avatarUrl({ id: u.id, avatarUpdatedAt }) };
}

meRouter.get("/profile", async (req, res) => {
  const userId = req.userId!;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: profileSelect });
  res.json({ profile: profileDto(user), stats: await stats(userId), recent: await recentActivity(userId) });
});

meRouter.patch("/profile", async (req, res) => {
  const body = z
    .object({
      name: z.string().trim().min(2, "Nom trop court.").max(60, "Nom trop long.").optional(),
      username: usernameSchema.optional(),
      bio: z.string().trim().max(160, "160 caractères maximum.").optional().transform((b) => (b === "" ? null : b)),
    })
    .parse(req.body);
  const userId = req.userId!;
  if (body.username) {
    const owner = await prisma.user.findUnique({ where: { username: body.username }, select: { id: true } });
    if (owner && owner.id !== userId) throw usernameTaken();
  }
  try {
    const user = await prisma.user.update({ where: { id: userId }, data: body, select: profileSelect });
    res.json({ profile: profileDto(user) });
  } catch (err) {
    if (isUsernameConflict(err)) throw usernameTaken();
    throw err;
  }
});

// ---------- Photo de profil ----------

meRouter.put("/avatar", async (req, res) => {
  const userId = req.userId!;
  const image = parseImage(req.body);
  const now = new Date();
  await prisma.$transaction([
    prisma.userAvatar.upsert({ where: { userId }, create: { userId, ...image }, update: image }),
    prisma.user.update({ where: { id: userId }, data: { avatarUpdatedAt: now } }),
  ]);
  res.json({ avatarUrl: avatarUrl({ id: userId, avatarUpdatedAt: now }) });
});

meRouter.delete("/avatar", async (req, res) => {
  const userId = req.userId!;
  await prisma.$transaction([
    prisma.userAvatar.deleteMany({ where: { userId } }),
    prisma.user.update({ where: { id: userId }, data: { avatarUpdatedAt: null } }),
  ]);
  res.status(204).end();
});

// ---------- Mes données (RGPD) ----------

meRouter.get("/export", async (req, res) => {
  const data = await account.exportData(req.userId!);
  const day = new Date().toISOString().slice(0, 10);
  res.set("Content-Disposition", `attachment; filename="shareflix-export-${day}.json"`);
  res.json(data);
});

meRouter.delete("/", rateLimiters.resetPassword, async (req, res) => {
  const { password } = z.object({ password: z.string().min(1, "Mot de passe requis.").max(128) }).parse(req.body);
  await account.deleteAccount(req.userId!, password);
  clearSessionCookies(res);
  res.status(204).end();
});

// ---------- Notifications ----------

meRouter.get("/notifications", async (req, res) => {
  const userId = req.userId!;
  const notifications = await prisma.notification.findMany({
    where: { userId },
    include: {
      actor: { select: publicUserSelect },
      group: { select: { id: true, name: true } },
      media: true,
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  res.json({
    notifications: notifications.map((n) => ({
      id: n.id,
      type: n.type,
      read: n.read,
      createdAt: n.createdAt,
      actor: userDto(n.actor),
      group: n.group,
      media: n.media ? mediaDto(n.media) : null,
    })),
  });
});

meRouter.post("/notifications/read", async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.userId!, read: false }, data: { read: true } });
  res.status(204).end();
});

// ---------- Profil d'un autre membre (uniquement si on partage un groupe) ----------

async function requireVisibleUser(targetId: string, userId: string) {
  if (targetId === userId) return;
  const shared = await prisma.group.count({
    where: { AND: [{ members: { some: { userId } } }, { members: { some: { userId: targetId } } }] },
  });
  if (!shared) throw new HttpError(404, "NOT_FOUND", "Utilisateur introuvable.");
}

usersRouter.get("/:id/avatar", async (req, res) => {
  const targetId = idParam(req.params.id);
  await requireVisibleUser(targetId, req.userId!);
  const avatar = await prisma.userAvatar.findUnique({ where: { userId: targetId } });
  if (!avatar) throw new HttpError(404, "NOT_FOUND", "Pas de photo.");
  sendImage(res, avatar);
});

usersRouter.get("/:id", async (req, res) => {
  const targetId = idParam(req.params.id);
  const userId = req.userId!;
  await requireVisibleUser(targetId, userId);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: targetId }, select: { ...publicUserSelect, bio: true } });
  const lists = await prisma.list.findMany({
    where: { ownerId: targetId, ...(targetId === userId ? {} : { isPublic: true }) },
    include: {
      items: { include: { media: true }, orderBy: { addedAt: "desc" }, take: 3 },
      _count: { select: { items: true } },
      followers: { where: { userId }, select: { userId: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  res.json({
    user: { ...userDto(user), bio: user.bio },
    stats: await stats(targetId),
    recent: await recentActivity(targetId),
    lists: lists.map((l) => ({
      id: l.id,
      name: l.name,
      itemCount: l._count.items,
      preview: l.items.map((i) => mediaDto(i.media)),
      following: l.followers.length > 0,
    })),
  });
});
