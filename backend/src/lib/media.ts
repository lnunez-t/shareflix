import { z } from "zod";
import type { Media } from "../generated/prisma/client.js";
import { avatarUrl } from "./images.js";
import { prisma } from "./prisma.js";
import * as tmdb from "./tmdb.js";

export const mediaTypeSchema = z.enum(["movie", "tv"]);
export const tmdbIdSchema = z.coerce.number().int().positive().max(100_000_000);
export const mediaRefSchema = z.object({ mediaType: mediaTypeSchema, tmdbId: tmdbIdSchema });

/** Copie locale d'un titre TMDB (créée ou rafraîchie depuis TMDB, jamais depuis le client). */
export async function ensureMedia(mediaType: tmdb.MediaType, tmdbId: number): Promise<Media> {
  const existing = await prisma.media.findUnique({ where: { mediaType_tmdbId: { mediaType, tmdbId } } });
  const DAY = 24 * 60 * 60 * 1000;
  if (existing && Date.now() - existing.updatedAt.getTime() < 7 * DAY) return existing;

  const d = await tmdb.details(mediaType, tmdbId);
  const data = { title: d.title, posterPath: d.posterPath, year: d.year, genres: d.genres.slice(0, 3) };
  return prisma.media.upsert({
    where: { mediaType_tmdbId: { mediaType, tmdbId } },
    create: { mediaType, tmdbId, ...data },
    update: data,
  });
}

export function findMedia(mediaType: tmdb.MediaType, tmdbId: number) {
  return prisma.media.findUnique({ where: { mediaType_tmdbId: { mediaType, tmdbId } } });
}

export type MediaDto = {
  mediaType: "movie" | "tv";
  tmdbId: number;
  title: string;
  posterPath: string | null;
  year: number | null;
  genres: string[];
};

export function mediaDto(m: Media): MediaDto {
  return {
    mediaType: m.mediaType,
    tmdbId: m.tmdbId,
    title: m.title,
    posterPath: m.posterPath,
    year: m.year,
    genres: m.genres,
  };
}

/** Infos publiques d'un utilisateur visibles par les autres (jamais l'e-mail). */
export function userDto(u: { id: string; name: string; username: string; avatarUpdatedAt: Date | null }) {
  return { id: u.id, name: u.name, username: u.username, avatarUrl: avatarUrl(u) };
}

export const publicUserSelect = { id: true, name: true, username: true, avatarUpdatedAt: true } as const;
