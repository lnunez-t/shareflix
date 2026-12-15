"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AppShell from "@/components/AppShell";
import { FormAlert } from "@/components/AuthShell";
import Avatar, { AvatarStack } from "@/components/Avatar";
import Button from "@/components/Button";
import { ArrowLeftIcon, BookmarkIcon, CheckIcon, EyeIcon, PlayIcon, PlusIcon, StarIcon, UsersIcon } from "@/components/Icons";
import Input from "@/components/Input";
import Poster from "@/components/Poster";
import Sheet from "@/components/Sheet";
import { ErrorState, Spinner } from "@/components/States";
import Tabs from "@/components/Tabs";
import { ApiError, api, type MediaDetails, type MediaSocial, type MediaType } from "@/lib/api";
import { backdropUrl, formatRuntime, mediaLabel } from "@/lib/media";
import { useApi } from "@/lib/useApi";

type Data = { media: MediaDetails; social: MediaSocial };

export default function MediaClient({ mediaType, tmdbId }: { mediaType: MediaType; tmdbId: number }) {
  return (
    <AppShell bleed>
      <MediaContent mediaType={mediaType} tmdbId={tmdbId} />
    </AppShell>
  );
}

function MediaContent({ mediaType, tmdbId }: { mediaType: MediaType; tmdbId: number }) {
  const router = useRouter();
  const { data, error, loading, reload, mutate } = useApi<Data>(api.catalog.detailsPath(mediaType, tmdbId));
  const [tab, setTab] = useState<"synopsis" | "infos" | "reviews">("synopsis");
  const [sheet, setSheet] = useState<"lists" | "groups" | "trailer" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (loading) return <Spinner className="py-32" />;
  if (error || !data) {
    return (
      <div className="flex flex-col gap-6 px-5 pt-8">
        <button type="button" onClick={() => router.back()} aria-label="Retour" className="w-fit"><ArrowLeftIcon /></button>
        {error && <ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} />}
      </div>
    );
  }

  const { media: m, social } = data;
  const backdrop = backdropUrl(m.backdropPath);
  const meta = [
    m.year,
    m.mediaType === "tv" ? (m.seasons ? `${m.seasons} saison${m.seasons > 1 ? "s" : ""}` : "Série") : formatRuntime(m.runtime),
    m.genres[0],
  ].filter(Boolean);
  const inAnyList = social.lists.some((l) => l.contains);

  async function toggleWatched() {
    setActionError(null);
    const next = !social.watched;
    mutate((d) => ({ ...d, social: { ...d.social, watched: next } }));
    try {
      await api.catalog.setWatched(m.mediaType, m.tmdbId, next);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Action impossible.");
      reload();
    }
  }

  return (
    <>
      {/* En-tête visuel */}
      <div className="relative">
        <div className="relative h-72 w-full overflow-hidden bg-[#14141C]">
          {backdrop && <Image src={backdrop} alt="" fill priority sizes="448px" className="object-cover opacity-70" />}
          <div className="absolute inset-0 bg-gradient-to-b from-[#08080D]/40 via-transparent to-[#08080D]" />
        </div>
        <div className="absolute inset-x-0 top-0 flex justify-between px-5 pt-6">
          <button type="button" onClick={() => router.back()} aria-label="Retour" className="rounded-full bg-black/40 p-2 backdrop-blur hover:bg-black/60">
            <ArrowLeftIcon />
          </button>
          <button type="button" onClick={() => setSheet("lists")} aria-label="Ajouter à une liste" className="rounded-full bg-black/40 p-2 backdrop-blur hover:bg-black/60">
            <BookmarkIcon filled={inAnyList} className={inAnyList ? "text-[#FF3B6B]" : ""} />
          </button>
        </div>
        <div className="-mt-24 flex items-end gap-4 px-5">
          <Poster path={m.posterPath} title={m.title} className="relative w-28 flex-shrink-0 shadow-2xl" sizes="112px" priority />
          <div className="relative min-w-0 pb-1">
            <p className="text-xs font-medium uppercase tracking-wide text-[#FF3B6B]">{mediaLabel(m.mediaType)}</p>
            <h1 className="text-2xl font-bold leading-tight">{m.title}</h1>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-5 px-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#A1A1AA]">
          <span>{meta.join(" • ")}</span>
          {m.rating !== null && (
            <span className="flex items-center gap-1 font-semibold text-white">
              <StarIcon className="text-[#F5A524]" /> {m.rating}/10
            </span>
          )}
        </div>

        {actionError && <FormAlert>{actionError}</FormAlert>}

        <div className="flex flex-col gap-3">
          <Button onClick={() => setSheet("lists")}>
            <PlusIcon size={18} /> Ajouter à la liste
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setSheet("groups")}>
              <UsersIcon size={18} /> Proposer
            </Button>
            <Button variant="secondary" onClick={toggleWatched}>
              {social.watched ? <CheckIcon size={18} className="text-[#4ADE80]" /> : <EyeIcon />} {social.watched ? "Vu" : "Déjà vu ?"}
            </Button>
          </div>
          {m.trailerKey && (
            <Button variant="secondary" onClick={() => setSheet("trailer")}>
              <PlayIcon className="text-[#FF3B6B]" /> Bande-annonce
            </Button>
          )}
        </div>

        <Tabs
          tabs={[
            { value: "synopsis", label: "Synopsis" },
            { value: "infos", label: "Infos" },
            { value: "reviews", label: `Avis${social.reviewStats.count ? ` (${social.reviewStats.count})` : ""}` },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === "synopsis" && (
          <p className="text-sm leading-relaxed text-[#C4C4CC]">{m.overview || "Pas de synopsis disponible en français."}</p>
        )}
        {tab === "infos" && <Infos media={m} />}
        {tab === "reviews" && <Reviews mediaType={m.mediaType} tmdbId={m.tmdbId} social={social} onChanged={reload} />}

        {social.recommendedBy.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold">Recommandé par</h2>
            <AvatarStack users={social.recommendedBy} max={6} size={38} />
          </section>
        )}
      </div>

      <Sheet open={sheet === "lists"} onClose={() => setSheet(null)} title="Ajouter à une liste">
        <ListsPanel media={m} social={social} onChanged={reload} />
      </Sheet>
      <Sheet open={sheet === "groups"} onClose={() => setSheet(null)} title="Proposer à un groupe">
        <GroupsPanel media={m} social={social} onChanged={reload} />
      </Sheet>
      <Sheet open={sheet === "trailer"} onClose={() => setSheet(null)} title="Bande-annonce">
        {m.trailerKey && (
          <div className="aspect-video overflow-hidden rounded-2xl bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(m.trailerKey)}?autoplay=1`}
              title={`Bande-annonce de ${m.title}`}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="h-full w-full"
            />
          </div>
        )}
      </Sheet>
    </>
  );
}

function Infos({ media: m }: { media: MediaDetails }) {
  const rows: [string, React.ReactNode][] = [
    ["Titre original", m.originalTitle],
    ["Sortie", m.releaseDate ? new Date(m.releaseDate).toLocaleDateString("fr-FR", { dateStyle: "long" }) : null],
    [m.mediaType === "tv" ? "Création" : "Réalisation", m.directors.join(", ") || null],
    ["Genres", m.genres.join(", ") || null],
    ["Durée", formatRuntime(m.runtime)],
    ["Saisons", m.seasons ? `${m.seasons} (${m.episodes ?? "?"} épisodes)` : null],
  ];
  return (
    <div className="flex flex-col gap-5">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-[#A1A1AA]">{k}</dt>
              <dd className="text-white">{v}</dd>
            </div>
          ))}
      </dl>
      {m.cast.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Distribution</h3>
          <ul className="grid grid-cols-2 gap-2 text-sm">
            {m.cast.map((c) => (
              <li key={c.name + c.character} className="rounded-xl bg-[#14141C] px-3 py-2">
                <p className="truncate font-medium">{c.name}</p>
                <p className="truncate text-xs text-[#A1A1AA]">{c.character}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Reviews({ mediaType, tmdbId, social, onChanged }: { mediaType: MediaType; tmdbId: number; social: MediaSocial; onChanged: () => void }) {
  const [rating, setRating] = useState(social.myReview?.rating ?? 0);
  const [comment, setComment] = useState(social.myReview?.comment ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [now] = useState(() => Date.now());

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.catalog.review(mediaType, tmdbId, rating, comment);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'enregistrer l'avis.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {social.reviewStats.average !== null && (
        <p className="text-sm text-[#A1A1AA]">
          Note moyenne ShareFlix : <span className="font-semibold text-white">{social.reviewStats.average}/10</span> ({social.reviewStats.count} avis)
        </p>
      )}

      <form onSubmit={save} className="flex flex-col gap-3 rounded-2xl bg-[#14141C] p-4">
        <p className="text-sm font-semibold">{social.myReview ? "Ton avis" : "Donne ton avis"}</p>
        {error && <FormAlert>{error}</FormAlert>}
        <div className="flex gap-1" role="radiogroup" aria-label="Note sur 10">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} sur 10`}
              onClick={() => setRating(n)}
              className={n <= rating ? "text-[#F5A524]" : "text-[#3A3A46]"}
            >
              <StarIcon size={22} />
            </button>
          ))}
        </div>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder="Un commentaire ? (facultatif)"
          className="rounded-xl border border-[#2A2A36] bg-[#1E1E28] p-3 text-sm text-white outline-none placeholder:text-[#A1A1AA] focus:border-[#8B2CFF]"
        />
        <div className="flex gap-2">
          <div className="flex-1">
            <Button type="submit" loading={saving} disabled={rating < 1}>
              {social.myReview ? "Mettre à jour" : "Publier"}
            </Button>
          </div>
          {social.myReview && (
            <button
              type="button"
              onClick={async () => {
                await api.catalog.deleteReview(mediaType, tmdbId);
                setRating(0);
                setComment("");
                onChanged();
              }}
              className="rounded-2xl bg-[#1E1E28] px-4 text-sm font-medium text-[#FF3B6B]"
            >
              Supprimer
            </button>
          )}
        </div>
      </form>

      {social.reviews.length === 0 ? (
        <p className="text-sm text-[#A1A1AA]">Aucun avis de tes groupes pour l&apos;instant.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {social.reviews.map((r) => (
            <li key={r.id} className="flex gap-3">
              <Avatar user={r.user} size={36} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm">
                  <span className="font-semibold">{r.user.name}</span>
                  <span className="flex items-center gap-0.5 text-xs text-[#F5A524]"><StarIcon size={12} /> {r.rating}/10</span>
                </p>
                {r.comment && <p className="mt-1 whitespace-pre-line text-sm text-[#C4C4CC]">{r.comment}</p>}
                <p className="mt-1 text-xs text-[#6B6B76]">
                  {new Date(r.updatedAt).getTime() > now - 86_400_000 ? "Aujourd'hui" : new Date(r.updatedAt).toLocaleDateString("fr-FR")}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ListsPanel({ media, social, onChanged }: { media: MediaDetails; social: MediaSocial; onChanged: () => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await action();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action impossible.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <FormAlert>{error}</FormAlert>}
      {social.lists.length === 0 && <p className="text-sm text-[#A1A1AA]">Tu n&apos;as pas encore de liste : crée la première ci-dessous.</p>}
      <ul className="flex flex-col gap-2">
        {social.lists.map((l) => (
          <li key={l.id}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() =>
                run(l.id, () =>
                  l.contains ? api.lists.removeMedia(l.id, media.mediaType, media.tmdbId) : api.lists.addItem(l.id, media.mediaType, media.tmdbId),
                )
              }
              className="flex w-full items-center justify-between rounded-2xl bg-[#1E1E28] px-4 py-3.5 text-left text-sm font-medium hover:bg-[#2A2A36] disabled:opacity-60"
            >
              {l.name}
              <span
                className={`flex h-5 w-5 items-center justify-center rounded border ${
                  l.contains ? "border-transparent bg-gradient-to-br from-[#FF3B6B] to-[#8B2CFF]" : "border-[#3A3A46]"
                }`}
              >
                {l.contains && <CheckIcon size={12} />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run("new", async () => {
            const { list } = await api.lists.create(name.trim());
            await api.lists.addItem(list.id, media.mediaType, media.tmdbId);
            setName("");
          });
        }}
      >
        <div className="flex-1">
          <Input label="Nouvelle liste" placeholder="Ex : Soirée d'horreur" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} />
        </div>
        <button type="submit" disabled={!name.trim() || busy !== null} className="h-13 rounded-2xl bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF] px-4 text-sm font-semibold disabled:opacity-40">
          Créer
        </button>
      </form>
    </div>
  );
}

function GroupsPanel({ media, social, onChanged }: { media: MediaDetails; social: MediaSocial; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (social.groups.length === 0) {
    return (
      <div className="flex flex-col gap-3 text-sm text-[#A1A1AA]">
        <p>Tu ne fais partie d&apos;aucun groupe.</p>
        <Link href="/pages/groups?new=1" className="font-semibold text-[#FF3B6B]">Créer un groupe →</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <FormAlert>{error}</FormAlert>}
      <ul className="flex flex-col gap-2">
        {social.groups.map((g) => (
          <li key={g.id}>
            {g.proposalId ? (
              <Link href={`/pages/groups/${g.id}`} className="flex items-center justify-between rounded-2xl bg-[#1E1E28] px-4 py-3.5 text-sm">
                <span className="font-medium">{g.name}</span>
                <span className="flex items-center gap-1 text-xs text-[#4ADE80]"><CheckIcon /> Déjà proposé</span>
              </Link>
            ) : (
              <button
                type="button"
                disabled={busy !== null}
                onClick={async () => {
                  setBusy(g.id);
                  setError(null);
                  try {
                    await api.groups.propose(g.id, media.mediaType, media.tmdbId);
                    onChanged();
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : "Proposition impossible.");
                  } finally {
                    setBusy(null);
                  }
                }}
                className="flex w-full items-center justify-between rounded-2xl bg-[#1E1E28] px-4 py-3.5 text-left text-sm hover:bg-[#2A2A36] disabled:opacity-60"
              >
                <span className="font-medium">{g.name}</span>
                <span className="text-xs font-semibold text-[#FF3B6B]">{busy === g.id ? "…" : "Proposer"}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
