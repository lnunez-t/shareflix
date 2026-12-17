import Link from "next/link";
import Poster from "@/components/Poster";
import type { MediaSummary } from "@/lib/api";
import { mediaHref } from "@/lib/media";

/** Vignette verticale (tendances, grilles de résultats). */
export default function MovieCard({ media, className = "w-28" }: { media: MediaSummary; className?: string }) {
  return (
    <Link href={mediaHref(media.mediaType, media.tmdbId)} className={`group flex flex-shrink-0 flex-col gap-1.5 ${className}`}>
      <Poster path={media.posterPath} title={media.title} className="transition-transform group-hover:scale-[1.03]" />
      <div>
        <p className="line-clamp-2 text-xs font-semibold leading-tight text-white">{media.title}</p>
        {media.year && <p className="text-[11px] text-[#A1A1AA]">{media.year}</p>}
      </div>
    </Link>
  );
}

/** Ligne horizontale : affiche + titre + infos (listes, propositions). */
export function MediaRow({
  media,
  subtitle,
  right,
  href = true,
}: {
  media: MediaSummary;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  href?: boolean;
}) {
  const meta = [media.year, media.mediaType === "tv" ? "Série" : null, media.genres?.[0]].filter(Boolean).join(" • ");
  // « Lien étiré » : seul le titre est un <a>, mais son ::after couvre toute la ligne. Le sous-titre peut
  // donc contenir ses propres liens (ex. le groupe) sans <a> imbriqués ; ils passent au-dessus du calque.
  const title = href ? (
    <Link
      href={mediaHref(media.mediaType, media.tmdbId)}
      className="after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[#8B2CFF]"
    >
      {media.title}
    </Link>
  ) : (
    media.title
  );
  return (
    <div className="relative flex items-center gap-3 rounded-2xl bg-[#14141C] p-2.5">
      <Poster path={media.posterPath} title={media.title} className="w-14 flex-shrink-0" sizes="56px" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-white">{title}</p>
        {meta && <p className="truncate text-xs text-[#A1A1AA]">{meta}</p>}
        {subtitle && (
          <div className="mt-1 text-xs text-[#A1A1AA] [&_a]:relative [&_a]:z-10 [&_button]:relative [&_button]:z-10">
            {subtitle}
          </div>
        )}
      </div>
      {right && <div className="relative z-10 flex-shrink-0">{right}</div>}
    </div>
  );
}
