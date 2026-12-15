import { Router } from "express";
import { z } from "zod";
import { ensureMedia, findMedia, mediaTypeSchema, publicUserSelect, tmdbIdSchema, userDto } from "../lib/media.js";
import { groupMateIds, notify } from "../lib/notify.js";
import { prisma } from "../lib/prisma.js";
import * as tmdb from "../lib/tmdb.js";
import { requireAuth } from "../middleware/auth.js";
import { rateLimiters } from "../middleware/security.js";

export const catalogRouter = Router();
catalogRouter.use(requireAuth, rateLimiters.catalog);

const page = z.coerce.number().int().min(1).max(500).default(1);
const scope = z.enum(["all", "movie", "tv"]).default("all");

catalogRouter.get("/trending", async (req, res) => {
  const { type } = z.object({ type: scope }).parse(req.query);
  res.json(await tmdb.trending(type));
});

catalogRouter.get("/search", async (req, res) => {
  const q = z
    .object({ q: z.string().trim().min(1).max(100), type: scope, page })
    .parse(req.query);
  res.json(await tmdb.search(q.q, q.type, q.page));
});

catalogRouter.get("/genres", async (_req, res) => {
  res.json({ genres: await tmdb.genres() });
});

catalogRouter.get("/discover", async (req, res) => {
  const q = z
    .object({ type: mediaTypeSchema, genre: z.coerce.number().int().positive(), page })
    .parse(req.query);
  res.json(await tmdb.discover(q.type, q.genre, q.page));
});

// ---------- Fiche d'un titre + état social ----------

const mediaParams = z.object({ type: mediaTypeSchema, id: tmdbIdSchema });

catalogRouter.get("/:type/:id", async (req, res) => {
  const { type, id } = mediaParams.parse(req.params);
  const userId = req.userId!;
  const details = await tmdb.details(type, id);
  const media = await findMedia(type, id);
  const mates = await groupMateIds(userId);

  const myGroups = await prisma.groupMember.findMany({
    where: { userId },
    select: { group: { select: { id: true, name: true } } },
    orderBy: { joinedAt: "asc" },
  });
  const myLists = await prisma.list.findMany({
    where: { ownerId: userId },
    select: { id: true, name: true },
    orderBy: { createdAt: "asc" },
  });

  if (!media) {
    return res.json({
      media: details,
      social: {
        watched: false,
        myReview: null,
        reviews: [],
        reviewStats: { count: 0, average: null },
        recommendedBy: [],
        lists: myLists.map((l) => ({ ...l, contains: false })),
        groups: myGroups.map((g) => ({ ...g.group, proposalId: null })),
      },
    });
  }

  const [watched, reviews, stats, proposals, listItems] = await Promise.all([
    prisma.watched.findUnique({ where: { userId_mediaId: { userId, mediaId: media.id } } }),
    prisma.review.findMany({
      where: { mediaId: media.id, userId: { in: [userId, ...mates] } },
      include: { user: { select: publicUserSelect } },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
    prisma.review.aggregate({ where: { mediaId: media.id }, _count: true, _avg: { rating: true } }),
    prisma.proposal.findMany({
      where: { mediaId: media.id, group: { members: { some: { userId } } } },
      select: { id: true, groupId: true, proposedBy: { select: publicUserSelect } },
    }),
    prisma.listItem.findMany({ where: { mediaId: media.id, list: { ownerId: userId } }, select: { listId: true } }),
  ]);

  // « Recommandé par » : membres de mes groupes qui l'ont proposé ou bien noté (≥ 7/10).
  const recommenders = new Map<string, Parameters<typeof userDto>[0]>();
  for (const p of proposals) if (p.proposedBy.id !== userId) recommenders.set(p.proposedBy.id, p.proposedBy);
  for (const r of reviews) if (r.rating >= 7 && r.user.id !== userId) recommenders.set(r.user.id, r.user);

  const inLists = new Set(listItems.map((l) => l.listId));
  const proposalByGroup = new Map(proposals.map((p) => [p.groupId, p.id]));
  const mine = reviews.find((r) => r.userId === userId);

  res.json({
    media: details,
    social: {
      watched: !!watched,
      myReview: mine ? { rating: mine.rating, comment: mine.comment } : null,
      reviews: reviews.map((r) => ({
        id: r.id,
        user: userDto(r.user),
        rating: r.rating,
        comment: r.comment,
        updatedAt: r.updatedAt,
      })),
      reviewStats: {
        count: stats._count,
        average: stats._avg.rating ? Math.round(stats._avg.rating * 10) / 10 : null,
      },
      recommendedBy: [...recommenders.values()].map(userDto),
      lists: myLists.map((l) => ({ ...l, contains: inLists.has(l.id) })),
      groups: myGroups.map((g) => ({ ...g.group, proposalId: proposalByGroup.get(g.group.id) ?? null })),
    },
  });
});

catalogRouter.put("/:type/:id/watched", async (req, res) => {
  const { type, id } = mediaParams.parse(req.params);
  const { watched } = z.object({ watched: z.boolean() }).parse(req.body);
  const userId = req.userId!;
  if (watched) {
    const media = await ensureMedia(type, id);
    await prisma.watched.upsert({
      where: { userId_mediaId: { userId, mediaId: media.id } },
      create: { userId, mediaId: media.id },
      update: {},
    });
  } else {
    const media = await findMedia(type, id);
    if (media) await prisma.watched.deleteMany({ where: { userId, mediaId: media.id } });
  }
  res.json({ watched });
});

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(10),
  comment: z.string().trim().max(1000).optional().transform((c) => c || null),
});

catalogRouter.put("/:type/:id/review", async (req, res) => {
  const { type, id } = mediaParams.parse(req.params);
  const body = reviewSchema.parse(req.body);
  const userId = req.userId!;
  const media = await ensureMedia(type, id);
  const existing = await prisma.review.findUnique({ where: { userId_mediaId: { userId, mediaId: media.id } } });
  const review = await prisma.review.upsert({
    where: { userId_mediaId: { userId, mediaId: media.id } },
    create: { userId, mediaId: media.id, ...body },
    update: body,
  });

  if (!existing) {
    // Prévient les membres des groupes où ce titre est proposé.
    const proposals = await prisma.proposal.findMany({
      where: { mediaId: media.id, group: { members: { some: { userId } } } },
      select: { groupId: true },
    });
    for (const { groupId } of proposals) {
      await notify(await groupMateIds(userId, groupId), { actorId: userId, type: "REVIEW", groupId, mediaId: media.id });
    }
  }
  res.json({ review: { rating: review.rating, comment: review.comment } });
});

catalogRouter.delete("/:type/:id/review", async (req, res) => {
  const { type, id } = mediaParams.parse(req.params);
  const media = await findMedia(type, id);
  if (media) await prisma.review.deleteMany({ where: { userId: req.userId!, mediaId: media.id } });
  res.status(204).end();
});
