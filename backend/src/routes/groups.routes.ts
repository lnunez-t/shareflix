import { randomInt } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../lib/errors.js";
import { groupPhotoUrl, parseImage, sendImage } from "../lib/images.js";
import { ensureMedia, mediaDto, mediaRefSchema, publicUserSelect, userDto } from "../lib/media.js";
import { groupMateIds, notify } from "../lib/notify.js";
import { idParam } from "../lib/params.js";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const groupsRouter = Router();
groupsRouter.use(requireAuth);

const MAX_GROUPS_PER_USER = 50;
const MAX_MEMBERS_PER_GROUP = 50;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I

function generateInviteCode() {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

const notFound = () => new HttpError(404, "NOT_FOUND", "Groupe introuvable.");

/** Vérifie l'appartenance au groupe. Un non-membre reçoit 404 : on ne révèle pas l'existence du groupe. */
async function requireMember(groupId: string, userId: string) {
  const member = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
  if (!member) throw notFound();
  return member;
}

async function requireOwner(groupId: string, userId: string) {
  const member = await requireMember(groupId, userId);
  if (member.role !== "OWNER") throw new HttpError(403, "FORBIDDEN", "Seul le créateur du groupe peut faire ça.");
  return member;
}

const nameSchema = z.string().trim().min(2, "Nom trop court.").max(50, "Nom trop long.");

// ---------- Propositions ----------

export const proposalInclude = {
  media: true,
  proposedBy: { select: publicUserSelect },
  votes: { include: { user: { select: publicUserSelect } }, orderBy: { createdAt: "asc" } },
} satisfies Prisma.ProposalInclude;

type ProposalWithRelations = Prisma.ProposalGetPayload<{ include: typeof proposalInclude }>;

export function proposalDto(p: ProposalWithRelations, userId: string) {
  return {
    id: p.id,
    groupId: p.groupId,
    status: p.status,
    media: mediaDto(p.media),
    proposedBy: userDto(p.proposedBy),
    likes: p.score,
    liked: p.votes.some((v) => v.userId === userId),
    likers: p.votes.slice(0, 4).map((v) => userDto(v.user)),
    createdAt: p.createdAt,
    watchedAt: p.watchedAt,
  };
}

/** Ordre « à regarder » : le plus de likes d'abord, puis la plus ancienne proposition. */
export const byScore = [{ score: "desc" }, { createdAt: "asc" }, { id: "asc" }] satisfies Prisma.ProposalOrderByWithRelationInput[];
const byWatchedAt = [{ watchedAt: "desc" }, { id: "asc" }] satisfies Prisma.ProposalOrderByWithRelationInput[];

export const PROPOSALS_PAGE_SIZE = 30;

// ---------- Groupes ----------

export async function listMyGroups(userId: string) {
  const groups = await prisma.group.findMany({
    where: { members: { some: { userId } } },
    include: {
      members: { include: { user: { select: publicUserSelect } }, orderBy: { joinedAt: "asc" } },
      _count: { select: { proposals: { where: { status: "TO_WATCH" } } } },
    },
    orderBy: { createdAt: "asc" },
  });
  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    photoUrl: groupPhotoUrl(g),
    role: g.members.find((m) => m.userId === userId)!.role,
    memberCount: g.members.length,
    members: g.members.slice(0, 4).map((m) => userDto(m.user)),
    toWatchCount: g._count.proposals,
  }));
}

groupsRouter.get("/", async (req, res) => {
  res.json({ groups: await listMyGroups(req.userId!) });
});

groupsRouter.post("/", async (req, res) => {
  const { name } = z.object({ name: nameSchema }).parse(req.body);
  const userId = req.userId!;
  const count = await prisma.groupMember.count({ where: { userId } });
  if (count >= MAX_GROUPS_PER_USER) {
    throw new HttpError(400, "TOO_MANY_GROUPS", `Tu fais déjà partie de ${MAX_GROUPS_PER_USER} groupes.`);
  }
  const group = await prisma.group.create({
    data: { name, inviteCode: generateInviteCode(), members: { create: { userId, role: "OWNER" } } },
  });
  res.status(201).json({ group: { id: group.id, name: group.name } });
});

groupsRouter.post("/join", async (req, res) => {
  const { code } = z
    .object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/, "Code invalide.") })
    .parse(req.body);
  const userId = req.userId!;
  const group = await prisma.group.findUnique({
    where: { inviteCode: code },
    include: { _count: { select: { members: true } } },
  });
  if (!group) throw new HttpError(404, "INVALID_INVITE", "Ce code d'invitation n'est pas valide.");

  const already = await prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: group.id, userId } } });
  if (already) return res.json({ group: { id: group.id, name: group.name }, alreadyMember: true });

  if (group._count.members >= MAX_MEMBERS_PER_GROUP) {
    throw new HttpError(400, "GROUP_FULL", "Ce groupe est complet.");
  }
  if ((await prisma.groupMember.count({ where: { userId } })) >= MAX_GROUPS_PER_USER) {
    throw new HttpError(400, "TOO_MANY_GROUPS", `Tu fais déjà partie de ${MAX_GROUPS_PER_USER} groupes.`);
  }
  await prisma.groupMember.create({ data: { groupId: group.id, userId } });
  await notify(await groupMateIds(userId, group.id), { actorId: userId, type: "MEMBER_JOINED", groupId: group.id });
  res.status(201).json({ group: { id: group.id, name: group.name }, alreadyMember: false });
});

groupsRouter.get("/:id", async (req, res) => {
  const groupId = idParam(req.params.id);
  const userId = req.userId!;
  const me = await requireMember(groupId, userId);
  const group = await prisma.group.findUniqueOrThrow({
    where: { id: groupId },
    include: {
      members: { include: { user: { select: publicUserSelect } }, orderBy: { joinedAt: "asc" } },
      _count: { select: { proposals: true } },
    },
  });
  res.json({
    group: {
      id: group.id,
      name: group.name,
      photoUrl: groupPhotoUrl(group),
      role: me.role,
      inviteCode: group.inviteCode,
      createdAt: group.createdAt,
      members: group.members.map((m) => ({ ...userDto(m.user), role: m.role })),
      proposalCount: group._count.proposals,
    },
  });
});

groupsRouter.patch("/:id", async (req, res) => {
  const groupId = idParam(req.params.id);
  await requireOwner(groupId, req.userId!);
  const { name } = z.object({ name: nameSchema }).parse(req.body);
  await prisma.group.update({ where: { id: groupId }, data: { name } });
  res.json({ group: { id: groupId, name } });
});

// ---------- Photo du groupe (visible par les membres, modifiable par le créateur) ----------

groupsRouter.get("/:id/photo", async (req, res) => {
  const groupId = idParam(req.params.id);
  await requireMember(groupId, req.userId!);
  const photo = await prisma.groupPhoto.findUnique({ where: { groupId } });
  if (!photo) throw new HttpError(404, "NOT_FOUND", "Pas de photo.");
  sendImage(res, photo);
});

groupsRouter.put("/:id/photo", async (req, res) => {
  const groupId = idParam(req.params.id);
  await requireOwner(groupId, req.userId!);
  const image = parseImage(req.body);
  const now = new Date();
  await prisma.$transaction([
    prisma.groupPhoto.upsert({ where: { groupId }, create: { groupId, ...image }, update: image }),
    prisma.group.update({ where: { id: groupId }, data: { photoUpdatedAt: now } }),
  ]);
  res.json({ photoUrl: groupPhotoUrl({ id: groupId, photoUpdatedAt: now }) });
});

groupsRouter.delete("/:id/photo", async (req, res) => {
  const groupId = idParam(req.params.id);
  await requireOwner(groupId, req.userId!);
  await prisma.$transaction([
    prisma.groupPhoto.deleteMany({ where: { groupId } }),
    prisma.group.update({ where: { id: groupId }, data: { photoUpdatedAt: null } }),
  ]);
  res.status(204).end();
});

groupsRouter.post("/:id/invite-code", async (req, res) => {
  const groupId = idParam(req.params.id);
  await requireOwner(groupId, req.userId!);
  const group = await prisma.group.update({ where: { id: groupId }, data: { inviteCode: generateInviteCode() } });
  res.json({ inviteCode: group.inviteCode });
});

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Retire un membre : la propriété passe au plus ancien membre restant, un groupe vide disparaît. */
export async function leaveGroup(tx: Tx, groupId: string, userId: string, role: "OWNER" | "MEMBER") {
  await tx.groupMember.delete({ where: { groupId_userId: { groupId, userId } } });
  const next = await tx.groupMember.findFirst({ where: { groupId }, orderBy: { joinedAt: "asc" } });
  if (!next) {
    await tx.group.delete({ where: { id: groupId } }); // dernier membre : le groupe disparaît
  } else if (role === "OWNER") {
    await tx.groupMember.update({ where: { groupId_userId: { groupId, userId: next.userId } }, data: { role: "OWNER" } });
  }
}

groupsRouter.post("/:id/leave", async (req, res) => {
  const groupId = idParam(req.params.id);
  const userId = req.userId!;
  const me = await requireMember(groupId, userId);
  await prisma.$transaction((tx) => leaveGroup(tx, groupId, userId, me.role));
  res.status(204).end();
});

groupsRouter.delete("/:id", async (req, res) => {
  const groupId = idParam(req.params.id);
  await requireOwner(groupId, req.userId!);
  await prisma.group.delete({ where: { id: groupId } });
  res.status(204).end();
});

groupsRouter.delete("/:id/members/:userId", async (req, res) => {
  const groupId = idParam(req.params.id);
  const targetId = idParam(req.params.userId);
  await requireOwner(groupId, req.userId!);
  if (targetId === req.userId) throw new HttpError(400, "CANNOT_REMOVE_SELF", "Utilise « Quitter le groupe ».");
  await prisma.groupMember.deleteMany({ where: { groupId, userId: targetId } });
  res.status(204).end();
});

// ---------- Propositions & votes ----------

groupsRouter.get("/:id/proposals", async (req, res) => {
  const groupId = idParam(req.params.id);
  const userId = req.userId!;
  await requireMember(groupId, userId);
  const { tab, offset } = z
    .object({
      tab: z.enum(["toWatch", "watched"]).default("toWatch"),
      offset: z.coerce.number().int().min(0).max(100_000).default(0),
    })
    .parse(req.query);

  const where: Prisma.ProposalWhereInput = { groupId, status: tab === "watched" ? "WATCHED" : "TO_WATCH" };

  // Pagination par décalage : le classement bouge avec les votes, un curseur n'aurait pas de sens.
  const rows = await prisma.proposal.findMany({
    where,
    include: proposalInclude,
    orderBy: tab === "watched" ? byWatchedAt : byScore,
    skip: offset,
    take: PROPOSALS_PAGE_SIZE + 1,
  });
  const hasMore = rows.length > PROPOSALS_PAGE_SIZE;
  res.json({
    proposals: rows.slice(0, PROPOSALS_PAGE_SIZE).map((p) => proposalDto(p, userId)),
    nextOffset: hasMore ? offset + PROPOSALS_PAGE_SIZE : null,
  });
});

groupsRouter.post("/:id/proposals", async (req, res) => {
  const groupId = idParam(req.params.id);
  const userId = req.userId!;
  await requireMember(groupId, userId);
  const { mediaType, tmdbId } = mediaRefSchema.parse(req.body);
  const media = await ensureMedia(mediaType, tmdbId);

  const existing = await prisma.proposal.findUnique({ where: { groupId_mediaId: { groupId, mediaId: media.id } } });
  if (existing) throw new HttpError(409, "ALREADY_PROPOSED", "Ce titre a déjà été proposé dans ce groupe.");

  const created = await prisma.proposal.create({
    data: {
      groupId,
      mediaId: media.id,
      proposedById: userId,
      score: 1,
      votes: { create: { userId } }, // la personne qui propose aime son titre (elle peut retirer son like)
    },
    select: { id: true },
  });
  // Relecture séparée : avec `include` sur une écriture, Prisma lance des lectures en parallèle
  // dans la même transaction, ce que pg déprécie (et refusera en v9).
  const proposal = await prisma.proposal.findUniqueOrThrow({ where: { id: created.id }, include: proposalInclude });
  await notify(await groupMateIds(userId, groupId), { actorId: userId, type: "PROPOSAL", groupId, mediaId: media.id });
  res.status(201).json({ proposal: proposalDto(proposal, userId) });
});

async function requireProposal(groupId: string, proposalId: string) {
  const proposal = await prisma.proposal.findFirst({ where: { id: proposalId, groupId } });
  if (!proposal) throw new HttpError(404, "NOT_FOUND", "Proposition introuvable.");
  return proposal;
}

/** Ajoute ou retire mon like. Idempotent : liker deux fois ne compte qu'une fois. */
groupsRouter.put("/:id/proposals/:pid/like", async (req, res) => {
  const groupId = idParam(req.params.id);
  const proposalId = idParam(req.params.pid);
  const userId = req.userId!;
  await requireMember(groupId, userId);
  const proposal = await requireProposal(groupId, proposalId);
  const { liked } = z.object({ liked: z.boolean() }).parse(req.body);

  // Like et compteur dans la même transaction ; le compteur avance du nombre de lignes réellement
  // créées ou supprimées (sûr si plusieurs personnes likent en même temps).
  const added = await prisma.$transaction(async (tx) => {
    const { count } = liked
      ? await tx.vote.createMany({ data: [{ proposalId, userId }], skipDuplicates: true })
      : await tx.vote.deleteMany({ where: { proposalId, userId } });
    if (count) await tx.proposal.update({ where: { id: proposalId }, data: { score: { increment: liked ? count : -count } } });
    return liked && count > 0;
  });
  if (added && proposal.proposedById !== userId) {
    // Pas de rafale de notifications si quelqu'un like / retire / like à nouveau.
    const recent = await prisma.notification.count({
      where: { type: "VOTE", actorId: userId, groupId, mediaId: proposal.mediaId, createdAt: { gt: new Date(Date.now() - 24 * 3600 * 1000) } },
    });
    if (!recent) await notify([proposal.proposedById], { actorId: userId, type: "VOTE", groupId, mediaId: proposal.mediaId });
  }
  const updated = await prisma.proposal.findUniqueOrThrow({ where: { id: proposalId }, include: proposalInclude });
  res.json({ proposal: proposalDto(updated, userId) });
});

groupsRouter.patch("/:id/proposals/:pid", async (req, res) => {
  const groupId = idParam(req.params.id);
  const proposalId = idParam(req.params.pid);
  const userId = req.userId!;
  await requireMember(groupId, userId);
  await requireProposal(groupId, proposalId);
  const { status } = z.object({ status: z.enum(["TO_WATCH", "WATCHED"]) }).parse(req.body);
  await prisma.proposal.update({
    where: { id: proposalId },
    data: { status, watchedAt: status === "WATCHED" ? new Date() : null },
  });
  const updated = await prisma.proposal.findUniqueOrThrow({ where: { id: proposalId }, include: proposalInclude });
  res.json({ proposal: proposalDto(updated, userId) });
});

groupsRouter.delete("/:id/proposals/:pid", async (req, res) => {
  const groupId = idParam(req.params.id);
  const proposalId = idParam(req.params.pid);
  const userId = req.userId!;
  const me = await requireMember(groupId, userId);
  const proposal = await requireProposal(groupId, proposalId);
  if (proposal.proposedById !== userId && me.role !== "OWNER") {
    throw new HttpError(403, "FORBIDDEN", "Seule la personne qui a proposé ce titre (ou le créateur du groupe) peut le retirer.");
  }
  await prisma.proposal.delete({ where: { id: proposalId } });
  res.status(204).end();
});
