import Link from "next/link";
import { ChevronRightIcon, GlobeIcon } from "@/components/Icons";
import Poster from "@/components/Poster";
import type { MediaSummary } from "@/lib/api";

type ListLike = {
  id: string;
  name: string;
  itemCount: number;
  preview: MediaSummary[];
  isPublic?: boolean;
  owner?: { name: string };
};

export default function ListRow({ list, showOwner = false }: { list: ListLike; showOwner?: boolean }) {
  return (
    <Link href={`/pages/lists/${list.id}`} className="flex items-center gap-3 rounded-2xl bg-[#14141C] p-2.5 hover:bg-[#1E1E28]">
      <div className="flex w-[4.5rem] flex-shrink-0 gap-1">
        {[0, 1].map((i) =>
          list.preview[i] ? (
            <Poster key={i} path={list.preview[i]!.posterPath} title={list.preview[i]!.title} className="w-8 rounded-md" sizes="32px" />
          ) : (
            <div key={i} className="aspect-[2/3] w-8 rounded-md bg-[#1E1E28]" />
          ),
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
          {list.name}
          {list.isPublic && <GlobeIcon size={13} className="flex-shrink-0 text-[#A1A1AA]" />}
        </p>
        <p className="text-xs text-[#A1A1AA]">
          {list.itemCount} titre{list.itemCount > 1 ? "s" : ""}
          {showOwner && list.owner && ` • par ${list.owner.name}`}
        </p>
      </div>
      <ChevronRightIcon className="text-[#A1A1AA]" />
    </Link>
  );
}

