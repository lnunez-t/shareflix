import Image from "next/image";
import { FilmIcon } from "@/components/Icons";
import { posterUrl } from "@/lib/media";

/** Affiche d'un titre au format 2:3, avec un repli si TMDB n'en a pas. */
export default function Poster({
  path,
  title,
  className = "",
  sizes = "120px",
  priority = false,
}: {
  path: string | null | undefined;
  title: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const url = posterUrl(path, "w342");
  return (
    <div className={`relative aspect-[2/3] overflow-hidden rounded-xl bg-[#1E1E28] ${className}`}>
      {url ? (
        <Image src={url} alt={title} fill sizes={sizes} className="object-cover" priority={priority} />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-[10px] text-[#A1A1AA]">
          <FilmIcon />
          <span className="line-clamp-2">{title}</span>
        </div>
      )}
    </div>
  );
}
