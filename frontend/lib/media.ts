import type { MediaType } from "@/lib/api";

const IMG = "https://image.tmdb.org/t/p";

export function posterUrl(path: string | null | undefined, size: "w185" | "w342" | "w500" = "w342") {
  return path ? `${IMG}/${size}${path}` : null;
}

export function backdropUrl(path: string | null | undefined) {
  return path ? `${IMG}/w1280${path}` : null;
}

/** URL de la fiche : /pages/movie/movie-693134 ou /pages/movie/tv-1396 */
export function mediaHref(mediaType: MediaType, tmdbId: number) {
  return `/pages/movie/${mediaType}-${tmdbId}`;
}

export function parseMediaSlug(slug: string): { mediaType: MediaType; tmdbId: number } | null {
  const m = /^(movie|tv)-(\d{1,9})$/.exec(slug);
  return m ? { mediaType: m[1] as MediaType, tmdbId: Number(m[2]) } : null;
}

export function mediaLabel(mediaType: MediaType) {
  return mediaType === "tv" ? "Série" : "Film";
}

export function formatRuntime(minutes: number | null) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? ` ${String(m).padStart(2, "0")}min` : ""}` : `${m}min`;
}

export function timeAgo(iso: string, now: number) {
  const diff = Math.max(0, now - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "à l'instant";
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  if (diff < 172800) return "hier";
  if (diff < 604800) return `il y a ${Math.floor(diff / 86400)} jours`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}
