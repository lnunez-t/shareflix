import { notFound } from "next/navigation";
import { parseMediaSlug } from "@/lib/media";
import MediaClient from "./MediaClient";

/** Fiche d'un film ou d'une série : /pages/movie/movie-693134 ou /pages/movie/tv-1396 */
export default async function MediaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ref = parseMediaSlug(id);
  if (!ref) notFound();
  return <MediaClient mediaType={ref.mediaType} tmdbId={ref.tmdbId} />;
}
