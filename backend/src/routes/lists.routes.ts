import { Router } from "express";
import { z } from "zod";
import { HttpError } from "../lib/errors.js";
import { ensureMedia, mediaDto, mediaRefSchema, publicUserSelect, userDto } from "../lib/media.js";
import { notify } from "../lib/notify.js";
import { idParam } from "../lib/params.js";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const listsRouter = Router();
listsRouter.use(requireAuth);

const MAX_LISTS = 100;
const MAX_ITEMS = 500;

const nameSchema = z.string().trim().min(1, "Donne un nom à ta liste.").max(50, "Nom trop long.");

const notFound = () => new HttpError(404, "NOT_FOUND", "Liste introuvable.");

/** Une liste est visible par son propriétaire, ou par tous si elle est publique. */
async function requireReadable(listId: string, userId: string) {
  const list = await prisma.list.findUnique({ where: { id: listId } });
  if (!list || (list.ownerId !== userId && !list.isPublic)) throw notFound();
  return list;
}

async function requireOwned(listId: string, userId: string) {
  const list = await prisma.list.findUnique({ where: { id: listId } });
  if (!list || list.ownerId !== userId) throw notFound();
  return list;
}

const summaryInclude = {
  owner: { select: publicUserSelect },
  items: { include: { media: true }, orderBy: { addedAt: "desc" as const }, take: 3 },
  _count: { select: { items: true, followers: true } },
};

type ListSummaryRow = {
  id: string;
  name: string;
  isPublic: boolean;
  createdAt: Date;
  owner: Parameters<typeof userDto>[0];
  items: { media: Parameters<typeof mediaDto>[0] }[];
  _count: { items: number; followers: number };
};

function listSummary(l: ListSummaryRow, userId: string) {
  return {
    id: l.id,
    name: l.name,
    isPublic: l.isPublic,
    isOwner: l.owner.id === userId,
    owner: userDto(l.owner),
    itemCount: l._count.items,
    followerCount: l._count.followers,
    preview: l.items.map((i) => mediaDto(i.media)),
    createdAt: l.createdAt,
  };
}

listsRouter.get("/", async (req, res) => {
  const userId = req.userId!;
  const { tab } = z.object({ tab: z.enum(["mine", "followed"]).default("mine") }).parse(req.query);
  const lists = await prisma.list.findMany({
    where:
      tab === "mine"
        ? { ownerId: userId }
        : { isPublic: true, followers: { some: { userId } } },
    include: summaryInclude,
    orderBy: { createdAt: "desc" },
  });
  res.json({ lists: lists.map((l) => listSummary(l, userId)) });
});

listsRouter.post("/", async (req, res) => {
  const userId = req.userId!;
  const body = z.object({ name: nameSchema, isPublic: z.boolean().default(false) }).parse(req.body);
  if ((await prisma.list.count({ where: { ownerId: userId } })) >= MAX_LISTS) {
    throw new HttpError(400, "TOO_MANY_LISTS", `Tu as atteint la limite de ${MAX_LISTS} listes.`);
  }
  // Création puis relecture : voir proposal.create dans groups.routes.ts.
  const { id } = await prisma.list.create({ data: { ownerId: userId, ...body }, select: { id: true } });
  const list = await prisma.list.findUniqueOrThrow({ where: { id }, include: summaryInclude });
  res.status(201).json({ list: listSummary(list, userId) });
});

listsRouter.get("/:id", async (req, res) => {
  const listId = idParam(req.params.id);
  const userId = req.userId!;
  await requireReadable(listId, userId);
  const list = await prisma.list.findUniqueOrThrow({
    where: { id: listId },
    include: {
      ...summaryInclude,
      items: { include: { media: true }, orderBy: { addedAt: "desc" } },
    },
  });
  const following = await prisma.listFollow.findUnique({ where: { listId_userId: { listId, userId } } });
  res.json({
    list: {
      ...listSummary({ ...list, items: list.items.slice(0, 3) }, userId),
      following: !!following,
      items: list.items.map((i) => ({ id: i.id, addedAt: i.addedAt, media: mediaDto(i.media) })),
    },
  });
});

listsRouter.patch("/:id", async (req, res) => {
  const listId = idParam(req.params.id);
  const userId = req.userId!;
  await requireOwned(listId, userId);
  const body = z.object({ name: nameSchema.optional(), isPublic: z.boolean().optional() }).parse(req.body);
  await prisma.$transaction(async (tx) => {
    await tx.list.update({ where: { id: listId }, data: body });
    // Une liste redevenue privée perd ses abonnés.
    if (body.isPublic === false) await tx.listFollow.deleteMany({ where: { listId } });
  });
  const list = await prisma.list.findUniqueOrThrow({ where: { id: listId }, include: summaryInclude });
  res.json({ list: listSummary(list, userId) });
});

listsRouter.delete("/:id", async (req, res) => {
  const listId = idParam(req.params.id);
  await requireOwned(listId, req.userId!);
  await prisma.list.delete({ where: { id: listId } });
  res.status(204).end();
});

listsRouter.post("/:id/items", async (req, res) => {
  const listId = idParam(req.params.id);
  await requireOwned(listId, req.userId!);
  const { mediaType, tmdbId } = mediaRefSchema.parse(req.body);
  if ((await prisma.listItem.count({ where: { listId } })) >= MAX_ITEMS) {
    throw new HttpError(400, "LIST_FULL", `Une liste ne peut pas dépasser ${MAX_ITEMS} titres.`);
  }
  const media = await ensureMedia(mediaType, tmdbId);
  const item = await prisma.listItem.upsert({
    where: { listId_mediaId: { listId, mediaId: media.id } },
    create: { listId, mediaId: media.id },
    update: {},
  });
  res.status(201).json({ item: { id: item.id, addedAt: item.addedAt, media: mediaDto(media) } });
});

listsRouter.delete("/:id/items/:itemId", async (req, res) => {
  const listId = idParam(req.params.id);
  const itemId = idParam(req.params.itemId);
  await requireOwned(listId, req.userId!);
  await prisma.listItem.deleteMany({ where: { id: itemId, listId } });
  res.status(204).end();
});

/** Retire un titre d'une liste à partir de sa référence TMDB (utile depuis la fiche d'un titre). */
listsRouter.delete("/:id/media/:mediaType/:tmdbId", async (req, res) => {
  const listId = idParam(req.params.id);
  await requireOwned(listId, req.userId!);
  const { mediaType, tmdbId } = mediaRefSchema.parse(req.params);
  await prisma.listItem.deleteMany({ where: { listId, media: { mediaType, tmdbId } } });
  res.status(204).end();
});

listsRouter.post("/:id/follow", async (req, res) => {
  const listId = idParam(req.params.id);
  const userId = req.userId!;
  const list = await requireReadable(listId, userId);
  if (list.ownerId === userId) throw new HttpError(400, "OWN_LIST", "Tu ne peux pas suivre ta propre liste.");
  const { count } = await prisma.listFollow.createMany({ data: [{ listId, userId }], skipDuplicates: true });
  if (count) {
    // Pas de rafale de notifications si quelqu'un suit / ne suit plus / suit à nouveau.
    const recent = await prisma.notification.count({
      where: { type: "LIST_FOLLOW", listId, actorId: userId, createdAt: { gt: new Date(Date.now() - 24 * 3600 * 1000) } },
    });
    if (!recent) await notify([list.ownerId], { actorId: userId, type: "LIST_FOLLOW", listId });
  }
  res.status(204).end();
});

listsRouter.delete("/:id/follow", async (req, res) => {
  const listId = idParam(req.params.id);
  await prisma.listFollow.deleteMany({ where: { listId, userId: req.userId! } });
  res.status(204).end();
});
