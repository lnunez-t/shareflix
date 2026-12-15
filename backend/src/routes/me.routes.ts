import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/errors.js";
import { MAX_STREAMS_PER_USER, publish, streamCount, subscribe } from "../lib/events.js";
import { avatarUrl, parseImage, sendImage } from "../lib/images.js";
import { mediaDto, publicUserSelect, userDto } from "../lib/media.js";
import { idParam } from "../lib/params.js";
import { prisma } from "../lib/prisma.js";
import { isUsernameConflict, usernameSchema, usernameTaken } from "../lib/username.js";
import { requireAuth } from "../middleware/auth.js";
import { rateLimiters } from "../middleware/security.js";
import * as account from "../services/account.service.js";
import { clearSessionCookies } from "./auth.routes.js";
import { byScore, listMyGroups, proposalDto, proposalInclude } from "./groups.routes.js";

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
      orderBy: byScore,
      take: 10,
    }),
    prisma.notification.count({ where: { userId, read: false } }),
  ]);
  const toWatch = proposals.map((p) => ({ ...proposalDto(p, userId), group: p.group }));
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

export const NOTIFICATIONS_PAGE_SIZE = 30;

/** Pagination par curseur (id de la dernière notification reçue) : stable même si d'autres arrivent. */
meRouter.get("/notifications", async (req, res) => {
  const userId = req.userId!;
  const { cursor } = z.object({ cursor: z.uuid().optional() }).parse(req.query);
  const rows = await prisma.notification.findMany({
    where: { userId },
    include: {
      actor: { select: publicUserSelect },
      group: { select: { id: true, name: true } },
      list: { select: { id: true, name: true } },
      media: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: NOTIFICATIONS_PAGE_SIZE + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > NOTIFICATIONS_PAGE_SIZE;
  const notifications = rows.slice(0, NOTIFICATIONS_PAGE_SIZE);
  res.json({
    nextCursor: hasMore ? notifications.at(-1)!.id : null,
    notifications: notifications.map((n) => ({
      id: n.id,
      type: n.type,
      read: n.read,
      createdAt: n.createdAt,
      actor: userDto(n.actor),
      group: n.group,
      list: n.list,
      media: n.media ? mediaDto(n.media) : null,
    })),
  });
});

// ---------- Temps réel (Server-Sent Events) ----------

/**
 * Flux d'événements de l'utilisateur. Il se ferme à l'expiration de l'access token :
 * le navigateur se reconnecte et passe de nouveau par requireAuth (session révoquée = fin du flux).
 */
meRouter.get("/events", async (req, res) => {
  const userId = req.userId!;
  if (streamCount(userId) >= MAX_STREAMS_PER_USER) {
    throw new HttpError(429, "TOO_MANY_STREAMS", "Trop de connexions ouvertes.");
  }
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // pas de mise en tampon derrière nginx
  });

  const sendUnread = async () => {
    const unread = await prisma.notification.count({ where: { userId, read: false } });
    if (!res.writableEnded) res.write(`event: notification\ndata: ${JSON.stringify({ unread })}\n\n`);
  };
  res.write("retry: 5000\n\n");
  await sendUnread();

  const unsubscribe = subscribe(userId, () => void sendUnread().catch(() => {}));
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 25_000);
  const ttl = Math.max(1_000, (req.tokenExp ?? 0) * 1000 - Date.now());
  const expiry = setTimeout(() => res.end(), ttl);

  const cleanup = () => {
    unsubscribe();
    clearInterval(heartbeat);
    clearTimeout(expiry);
  };
  res.on("close", cleanup);
});

/** Nombre de non-lus seul : interrogé régulièrement quand le temps réel (SSE) n'est pas disponible. */
meRouter.get("/notifications/unread", async (req, res) => {
  res.json({ unread: await prisma.notification.count({ where: { userId: req.userId!, read: false } }) });
});

meRouter.post("/notifications/read", async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.userId!, read: false }, data: { read: true } });
  publish([req.userId!], { type: "notification" }); // les autres onglets mettent leur pastille à jour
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
