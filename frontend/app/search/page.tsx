"use client";

import { useState } from "react";
import AppShell from "@/components/AppShell";
import { ChevronDownIcon, ChevronRightIcon } from "@/components/Icons";
import MovieCard from "@/components/MovieCard";
import SearchBar from "@/components/SearchBar";
import Sheet from "@/components/Sheet";
import { EmptyState, ErrorState, SectionHeader, Spinner } from "@/components/States";
import { Chips } from "@/components/Tabs";
import { api, type Genre, type MediaSummary, type MediaType, type Paged } from "@/lib/api";
import { useApi, useDebounced } from "@/lib/useApi";

type Scope = "all" | MediaType;

export default function SearchPage() {
  return (
    <AppShell>
      <SearchContent />
    </AppShell>
  );
}

function SearchContent() {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [genre, setGenre] = useState<Genre | null>(null);
  const [page, setPage] = useState(1);
  const [genresOpen, setGenresOpen] = useState(false);
  const q = useDebounced(query.trim());

  const genres = useApi<{ genres: Genre[] }>(api.catalog.genresPath);

  // Un genre s'applique aux films ou aux séries : « Tout » se rabat sur le premier type compatible.
  const genreType: MediaType | null = genre ? (scope !== "all" && genre.types.includes(scope) ? scope : genre.types[0]!) : null;
  const resultsPath = q
    ? api.catalog.searchPath(q, scope, page)
    : genre && genreType
      ? api.catalog.discoverPath(genreType, genre.id, page)
      : null;
  const results = useApi<Paged<MediaSummary>>(resultsPath);
  const trending = useApi<Paged<MediaSummary>>(resultsPath ? null : api.catalog.trendingPath(scope));

  const resetPage = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  const visibleGenres = (genres.data?.genres ?? []).filter((g) => scope === "all" || g.types.includes(scope));

  return (
    <>
      <h1 className="text-2xl font-bold">Recherche</h1>
      <SearchBar value={query} onChange={resetPage(setQuery)} />
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Chips
            options={[
              { value: "all", label: "Tout" },
              { value: "movie", label: "Films" },
              { value: "tv", label: "Séries" },
            ]}
            value={scope}
            onChange={resetPage(setScope)}
          />
        </div>
        <button
          type="button"
          onClick={() => setGenresOpen(true)}
          className={`flex flex-shrink-0 items-center gap-1 rounded-full px-4 py-1.5 text-sm font-medium ${
            genre ? "bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF] text-white" : "bg-[#1E1E28] text-[#A1A1AA]"
          }`}
        >
          {genre?.name ?? "Genres"} <ChevronDownIcon size={14} />
        </button>
      </div>

      {resultsPath ? (
        <section className="flex flex-col gap-4">
          <SectionHeader
            title={q ? `Résultats pour « ${q} »` : `${genre!.name} • ${genreType === "tv" ? "Séries" : "Films"}`}
            action={
              !q && genre ? (
                <button type="button" onClick={() => {
                  setGenre(null);
                  setPage(1);
                }} className="text-sm font-medium text-[#FF3B6B]">
                  Effacer
                </button>
              ) : undefined
            }
          />
          {results.loading && <Spinner />}
          {results.error && <ErrorState error={results.error} onRetry={results.reload} />}
          {results.data?.results.length === 0 && <EmptyState title="Aucun résultat" text="Essaie avec d'autres mots-clés." />}
          <div className="grid grid-cols-3 gap-x-3 gap-y-5">
            {results.data?.results.map((m) => (
              <MovieCard key={`${m.mediaType}-${m.tmdbId}`} media={m} className="w-full" />
            ))}
          </div>
          {results.data && results.data.totalPages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="font-medium text-[#FF3B6B] disabled:text-[#3A3A46]">
                ← Précédent
              </button>
              <span className="text-[#A1A1AA]">Page {page} / {results.data.totalPages}</span>
              <button type="button" disabled={page >= results.data.totalPages} onClick={() => setPage((p) => p + 1)} className="font-medium text-[#FF3B6B] disabled:text-[#3A3A46]">
                Suivant →
              </button>
            </div>
          )}
        </section>
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <SectionHeader title="Tendances" />
            {trending.loading && <Spinner />}
            {trending.error && <ErrorState error={trending.error} onRetry={trending.reload} />}
            <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
              {trending.data?.results.slice(0, 15).map((m) => (
                <MovieCard key={`${m.mediaType}-${m.tmdbId}`} media={m} />
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <SectionHeader
              title="Genres populaires"
              action={
                <button type="button" onClick={() => setGenresOpen(true)} className="text-sm font-medium text-[#FF3B6B]">
                  Voir tout
                </button>
              }
            />
            <div className="grid grid-cols-2 gap-2">
              {visibleGenres.slice(0, 6).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setGenre(g);
                    setPage(1);
                  }}
                  className="flex items-center justify-between rounded-2xl bg-[#14141C] px-4 py-3.5 text-left text-sm font-medium hover:bg-[#1E1E28]"
                >
                  {g.name}
                  <ChevronRightIcon size={16} className="text-[#A1A1AA]" />
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      <Sheet open={genresOpen} onClose={() => setGenresOpen(false)} title="Genres">
        <div className="grid grid-cols-2 gap-2">
          {visibleGenres.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setGenre(g);
                setQuery("");
                setPage(1);
                setGenresOpen(false);
              }}
              className={`rounded-2xl px-4 py-3 text-left text-sm font-medium ${
                genre?.id === g.id ? "bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF]" : "bg-[#1E1E28] hover:bg-[#2A2A36]"
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
