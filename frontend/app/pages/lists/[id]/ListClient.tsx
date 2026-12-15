"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import AppShell from "@/components/AppShell";
import { FormAlert } from "@/components/AuthShell";
import Button from "@/components/Button";
import { GlobeIcon, LockIcon, MoreIcon, PlusIcon, TrashIcon } from "@/components/Icons";
import Input from "@/components/Input";
import MediaPicker from "@/components/MediaPicker";
import MobileHeader from "@/components/MobileHeader";
import { MediaRow } from "@/components/MovieCard";
import Sheet from "@/components/Sheet";
import { EmptyState, ErrorState, Spinner } from "@/components/States";
import { ApiError, api, type ListDetails, type MediaSummary } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function ListClient({ id }: { id: string }) {
  return (
    <AppShell>
      <ListContent id={id} />
    </AppShell>
  );
}

function ListContent({ id }: { id: string }) {
  const router = useRouter();
  const { data, error, loading, reload, mutate } = useApi<{ list: ListDetails }>(`/lists/${id}`);
  const [sheet, setSheet] = useState<"add" | "edit" | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (loading) return <Spinner />;
  if (error || !data) {
    return (
      <>
        <MobileHeader back="/pages/lists" title="Liste" />
        {error && <ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} />}
      </>
    );
  }
  const list = data.list;

  async function run(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
      reload();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Action impossible.");
    }
  }

  async function add(m: MediaSummary) {
    setBusyKey(`${m.mediaType}-${m.tmdbId}`);
    await run(() => api.lists.addItem(id, m.mediaType, m.tmdbId));
    setBusyKey(null);
  }

  return (
    <>
      <MobileHeader
        back="/pages/lists"
        title={list.name}
        subtitle={
          <span className="flex items-center gap-1.5">
            {list.isPublic ? <GlobeIcon size={13} /> : <LockIcon size={13} />}
            {list.isPublic ? "Publique" : "Privée"} • {list.itemCount} titre{list.itemCount > 1 ? "s" : ""}
            {!list.isOwner && ` • par ${list.owner.name}`}
          </span>
        }
        right={
          list.isOwner ? (
            <button type="button" onClick={() => setSheet("edit")} aria-label="Modifier la liste" className="rounded-full p-2 hover:bg-white/10">
              <MoreIcon />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => run(() => (list.following ? api.lists.unfollow(id) : api.lists.follow(id)))}
              className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${
                list.following ? "border border-[#2A2A36]" : "bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF]"
              }`}
            >
              {list.following ? "Suivie ✓" : "Suivre"}
            </button>
          )
        }
      />

      {actionError && <FormAlert>{actionError}</FormAlert>}

      {list.items.length === 0 ? (
        <EmptyState title="Liste vide" text={list.isOwner ? "Ajoute ton premier film ou ta première série." : undefined} />
      ) : (
        <ul className="flex flex-col gap-2">
          {list.items.map((item) => (
            <li key={item.id}>
              <MediaRow
                media={item.media}
                right={
                  list.isOwner && (
                    <button
                      type="button"
                      aria-label={`Retirer ${item.media.title}`}
                      onClick={() => {
                        mutate((d) => ({ list: { ...d.list, items: d.list.items.filter((i) => i.id !== item.id), itemCount: d.list.itemCount - 1 } }));
                        run(() => api.lists.removeItem(id, item.id));
                      }}
                      className="rounded-full p-2 text-[#A1A1AA] hover:bg-white/10 hover:text-[#FF3B6B]"
                    >
                      <TrashIcon size={16} />
                    </button>
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}

      {list.isOwner && (
        <div className="sticky bottom-24 z-20">
          <Button onClick={() => setSheet("add")}>
            <PlusIcon size={18} /> Ajouter un titre
          </Button>
        </div>
      )}

      <Sheet open={sheet === "add"} onClose={() => setSheet(null)} title="Ajouter à la liste">
        <MediaPicker
          onPick={add}
          busyKey={busyKey}
          disabledKeys={list.items.map((i) => `${i.media.mediaType}-${i.media.tmdbId}`)}
        />
      </Sheet>
      <Sheet open={sheet === "edit"} onClose={() => setSheet(null)} title="Modifier la liste">
        <EditList
          list={list}
          onSaved={() => {
            setSheet(null);
            reload();
          }}
          onDeleted={() => router.replace("/pages/lists")}
        />
      </Sheet>
    </>
  );
}

function EditList({ list, onSaved, onDeleted }: { list: ListDetails; onSaved: () => void; onDeleted: () => void }) {
  const [name, setName] = useState(list.name);
  const [isPublic, setIsPublic] = useState(list.isPublic);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
          await api.lists.update(list.id, { name: name.trim(), isPublic });
          onSaved();
        } catch (err) {
          setError(err instanceof ApiError ? (err.fields.name ?? err.message) : "Une erreur est survenue.");
        } finally {
          setLoading(false);
        }
      }}
    >
      {error && <FormAlert>{error}</FormAlert>}
      <Input label="Nom" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} />
      <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#1E1E28] px-4 py-3">
        <span>
          <span className="block text-sm font-medium">Liste publique</span>
          <span className="block text-xs text-[#A1A1AA]">
            {list.isPublic && !isPublic ? "En la rendant privée, ses abonnés la perdront." : "Visible et suivable par les membres de tes groupes."}
          </span>
        </span>
        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="h-5 w-5 accent-[#FF3B6B]" />
      </label>
      {list.isPublic && (
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(`${window.location.origin}/pages/lists/${list.id}`);
            setCopied(true);
          }}
          className="text-left text-sm font-medium text-[#FF3B6B]"
        >
          {copied ? "Lien copié ✓" : "Copier le lien de la liste"} ({list.followerCount} abonné{list.followerCount > 1 ? "s" : ""})
        </button>
      )}
      <Button type="submit" loading={loading} disabled={!name.trim()}>Enregistrer</Button>
      <button
        type="button"
        onClick={async () => {
          if (!confirm(`Supprimer la liste « ${list.name} » ?`)) return;
          await api.lists.remove(list.id);
          onDeleted();
        }}
        className="flex items-center justify-center gap-2 py-2 text-sm font-medium text-[#FF3B6B]"
      >
        <TrashIcon size={16} /> Supprimer la liste
      </button>
    </form>
  );
}
