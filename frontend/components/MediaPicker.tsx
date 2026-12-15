"use client";

import { useState } from "react";
import Poster from "@/components/Poster";
import SearchBar from "@/components/SearchBar";
import { Spinner } from "@/components/States";
import { api, type MediaSummary, type Paged } from "@/lib/api";
import { mediaLabel } from "@/lib/media";
import { useApi, useDebounced } from "@/lib/useApi";

/** Recherche d'un titre TMDB à sélectionner (proposition dans un groupe, ajout à une liste…). */
export default function MediaPicker({
  onPick,
  disabledKeys = [],
  busyKey,
}: {
  onPick: (media: MediaSummary) => void;
  disabledKeys?: string[];
  busyKey?: string | null;
}) {
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim());
  const { data, loading, error } = useApi<Paged<MediaSummary>>(q ? api.catalog.searchPath(q) : api.catalog.trendingPath());

  return (
    <div className="flex flex-col gap-4">
      <SearchBar value={query} onChange={setQuery} autoFocus />
      <p className="text-xs font-medium uppercase tracking-wide text-[#A1A1AA]">{q ? "Résultats" : "Tendances"}</p>
      {loading && <Spinner />}
      {error && <p className="text-sm text-[#FF8FA8]">{error.message}</p>}
      {data && data.results.length === 0 && <p className="text-sm text-[#A1A1AA]">Aucun résultat.</p>}
      <ul className="flex flex-col gap-2">
        {data?.results.map((m) => {
          const key = `${m.mediaType}-${m.tmdbId}`;
          const disabled = disabledKeys.includes(key);
          return (
            <li key={key}>
              <button
                type="button"
                disabled={disabled || !!busyKey}
                onClick={() => onPick(m)}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#1E1E28] p-2 text-left hover:bg-[#2A2A36] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Poster path={m.posterPath} title={m.title} className="w-11 flex-shrink-0" sizes="44px" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{m.title}</p>
                  <p className="text-xs text-[#A1A1AA]">
                    {[m.year, mediaLabel(m.mediaType)].filter(Boolean).join(" • ")}
                  </p>
                </div>
                <span className="pr-2 text-xs font-medium text-[#FF3B6B]">
                  {busyKey === key ? "…" : disabled ? "Déjà ajouté" : "Choisir"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
