import MovieCard from "@/components/MovieCard";
import { SectionHeader } from "@/components/States";
import type { Activity, Stats } from "@/lib/api";

export function StatsRow({ stats }: { stats: Stats }) {
  const items = [
    { value: stats.lists, label: "Listes créées" },
    { value: stats.moviesWatched, label: "Films vus" },
    { value: stats.showsWatched, label: "Séries vues" },
  ];
  return (
    <div className="grid grid-cols-3 rounded-2xl bg-[#14141C] py-4">
      {items.map((s) => (
        <div key={s.label} className="text-center">
          <p className="text-xl font-bold">{s.value}</p>
          <p className="text-xs text-[#A1A1AA]">{s.label}</p>
        </div>
      ))}
    </div>
  );
}

export function RecentActivity({ recent, empty }: { recent: Activity[]; empty: string }) {
  return (
    <section className="flex flex-col gap-3">
      <SectionHeader title="Activité récente" />
      {recent.length === 0 ? (
        <p className="text-sm text-[#A1A1AA]">{empty}</p>
      ) : (
        <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {recent.map((a) => (
            <MovieCard key={`${a.media.mediaType}-${a.media.tmdbId}`} media={a.media} className="w-24" />
          ))}
        </div>
      )}
    </section>
  );
}
