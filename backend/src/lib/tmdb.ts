import { env } from "../config.js";
import { HttpError } from "./errors.js";

/**
 * Client TMDB côté serveur : la clé ne quitte jamais le backend.
 * Les réponses sont normalisées et mises en cache quelques minutes.
 */

const BASE_URL = "https://api.themoviedb.org/3";
const LANGUAGE = "fr-FR";
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;

export type MediaType = "movie" | "tv";

export type MediaSummary = {
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  rating: number | null;
};

export type MediaDetails = MediaSummary & {
  originalTitle: string;
  backdropPath: string | null;
  overview: string;
  genres: string[];
  runtime: number | null;
  seasons: number | null;
  episodes: number | null;
  releaseDate: string | null;
  status: string | null;
  trailerKey: string | null;
  directors: string[];
  cast: { name: string; character: string; profilePath: string | null }[];
};

export type Genre = { id: number; name: string; types: MediaType[] };

// ---------- HTTP + cache ----------

const cache = new Map<string, { expires: number; value: unknown }>();

export function clearTmdbCache() {
  cache.clear();
}

async function tmdbGet<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const key = env.TMDB_API_KEY;
  if (!key) {
    throw new HttpError(503, "TMDB_NOT_CONFIGURED", "Le catalogue de films n'est pas configuré (TMDB_API_KEY manquante).");
  }

  const url = new URL(BASE_URL + path);
  url.searchParams.set("language", LANGUAGE);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));

  const cacheKey = url.toString();
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.value as T;

  // Jeton v4 (JWT) en en-tête, clé v3 en paramètre.
  const headers: Record<string, string> = { Accept: "application/json" };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);

  let res: Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  } catch {
    throw new HttpError(502, "TMDB_UNAVAILABLE", "Le catalogue de films est momentanément indisponible.");
  }
  if (res.status === 404) throw new HttpError(404, "MEDIA_NOT_FOUND", "Titre introuvable.");
  if (!res.ok) throw new HttpError(502, "TMDB_UNAVAILABLE", "Le catalogue de films est momentanément indisponible.");

  const value = (await res.json()) as T;
  if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(cacheKey, { expires: Date.now() + CACHE_TTL_MS, value });
  return value;
}

// ---------- Normalisation ----------

type RawItem = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  overview?: string;
};

type RawPage = { page: number; total_pages: number; results: RawItem[] };

function yearOf(date?: string | null): number | null {
  const y = date ? Number.parseInt(date.slice(0, 4), 10) : NaN;
  return Number.isFinite(y) ? y : null;
}

function toSummary(item: RawItem, fallbackType?: MediaType): MediaSummary | null {
  const type = (item.media_type ?? fallbackType) as MediaType | undefined;
  if (type !== "movie" && type !== "tv") return null;
  return {
    mediaType: type,
    tmdbId: item.id,
    title: item.title ?? item.name ?? "Sans titre",
    year: yearOf(item.release_date ?? item.first_air_date),
    posterPath: item.poster_path ?? null,
    rating: item.vote_count ? Math.round((item.vote_average ?? 0) * 10) / 10 : null,
  };
}

function toPage(raw: RawPage, fallbackType?: MediaType) {
  return {
    page: raw.page,
    totalPages: Math.min(raw.total_pages, 500),
    results: raw.results.map((r) => toSummary(r, fallbackType)).filter((r): r is MediaSummary => r !== null),
  };
}

// ---------- API publique ----------

export async function trending(type: "all" | MediaType = "all") {
  return toPage(await tmdbGet<RawPage>(`/trending/${type}/week`), type === "all" ? undefined : type);
}

export async function search(query: string, type: "all" | MediaType = "all", page = 1) {
  const path = type === "all" ? "/search/multi" : `/search/${type}`;
  return toPage(
    await tmdbGet<RawPage>(path, { query, page, include_adult: "false" }),
    type === "all" ? undefined : type,
  );
}

export async function discover(type: MediaType, genreId: number, page = 1) {
  return toPage(
    await tmdbGet<RawPage>(`/discover/${type}`, {
      with_genres: genreId,
      page,
      sort_by: "popularity.desc",
      include_adult: "false",
    }),
    type,
  );
}

export async function genres(): Promise<Genre[]> {
  const [movie, tv] = await Promise.all([
    tmdbGet<{ genres: { id: number; name: string }[] }>("/genre/movie/list"),
    tmdbGet<{ genres: { id: number; name: string }[] }>("/genre/tv/list"),
  ]);
  const byId = new Map<number, Genre>();
  for (const g of movie.genres) byId.set(g.id, { id: g.id, name: g.name, types: ["movie"] });
  for (const g of tv.genres) {
    const existing = byId.get(g.id);
    if (existing) existing.types.push("tv");
    else byId.set(g.id, { id: g.id, name: g.name, types: ["tv"] });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

type RawDetails = RawItem & {
  genres?: { id: number; name: string }[];
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  status?: string;
  created_by?: { name: string }[];
  videos?: { results: { key: string; site: string; type: string; official?: boolean; iso_639_1?: string }[] };
  credits?: {
    cast: { name: string; character: string; profile_path: string | null }[];
    crew: { name: string; job: string }[];
  };
};

export async function details(type: MediaType, id: number): Promise<MediaDetails> {
  const raw = await tmdbGet<RawDetails>(`/${type}/${id}`, {
    append_to_response: "videos,credits",
    include_video_language: "fr,en,null",
  });
  const summary = toSummary(raw, type)!;
  const videos = (raw.videos?.results ?? []).filter((v) => v.site === "YouTube");
  const trailer =
    videos.find((v) => v.type === "Trailer" && v.iso_639_1 === "fr") ??
    videos.find((v) => v.type === "Trailer") ??
    videos.find((v) => v.type === "Teaser");

  return {
    ...summary,
    originalTitle: raw.original_title ?? raw.original_name ?? summary.title,
    backdropPath: raw.backdrop_path ?? null,
    overview: raw.overview ?? "",
    genres: (raw.genres ?? []).map((g) => g.name),
    runtime: raw.runtime ?? raw.episode_run_time?.[0] ?? null,
    seasons: raw.number_of_seasons ?? null,
    episodes: raw.number_of_episodes ?? null,
    releaseDate: raw.release_date ?? raw.first_air_date ?? null,
    status: raw.status ?? null,
    trailerKey: trailer?.key ?? null,
    directors:
      type === "tv"
        ? (raw.created_by ?? []).map((c) => c.name)
        : (raw.credits?.crew ?? []).filter((c) => c.job === "Director").map((c) => c.name),
    cast: (raw.credits?.cast ?? []).slice(0, 10).map((c) => ({
      name: c.name,
      character: c.character,
      profilePath: c.profile_path,
    })),
  };
}
