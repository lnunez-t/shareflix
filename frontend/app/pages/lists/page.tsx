"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import AppShell from "@/components/AppShell";
import { FormAlert } from "@/components/AuthShell";
import Button from "@/components/Button";
import { ListIcon, PlusIcon } from "@/components/Icons";
import ListRow from "@/components/ListRow";
import Input from "@/components/Input";
import MobileHeader from "@/components/MobileHeader";
import Sheet from "@/components/Sheet";
import { EmptyState, ErrorState, Spinner } from "@/components/States";
import Tabs from "@/components/Tabs";
import { ApiError, api, type ListSummary } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function ListsPage() {
  return (
    <AppShell>
      <ListsContent />
    </AppShell>
  );
}

function ListsContent() {
  const [tab, setTab] = useState<"mine" | "followed">("mine");
  const { data, error, loading, reload } = useApi<{ lists: ListSummary[] }>(`/lists?tab=${tab}`);
  const [creating, setCreating] = useState(false);

  return (
    <>
      <MobileHeader
        title="Mes listes"
        right={
          <button type="button" onClick={() => setCreating(true)} aria-label="Créer une liste" className="rounded-full p-2 hover:bg-white/10">
            <PlusIcon size={24} />
          </button>
        }
      />
      <Tabs
        tabs={[
          { value: "mine", label: "Mes listes" },
          { value: "followed", label: "Listes suivies" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.lists.length === 0 &&
        (tab === "mine" ? (
          <EmptyState
            icon={<ListIcon size={28} />}
            title="Aucune liste"
            text="Rassemble tes films et séries préférés dans des listes (À voir absolument, Soirée d'horreur…)."
            action={<button type="button" onClick={() => setCreating(true)} className="text-sm font-semibold text-[#FF3B6B]">Créer une liste</button>}
          />
        ) : (
          <EmptyState
            icon={<ListIcon size={28} />}
            title="Tu ne suis aucune liste"
            text="Ouvre le profil d'un membre de tes groupes pour découvrir et suivre ses listes publiques."
          />
        ))}
      <ul className="flex flex-col gap-2">
        {data?.lists.map((l) => (
          <li key={l.id}>
            <ListRow list={l} showOwner={tab === "followed"} />
          </li>
        ))}
      </ul>
      <Sheet open={creating} onClose={() => setCreating(false)} title="Nouvelle liste">
        <CreateListForm />
      </Sheet>
    </>
  );
}

function CreateListForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
          const { list } = await api.lists.create(name.trim(), isPublic);
          router.push(`/pages/lists/${list.id}`);
        } catch (err) {
          setError(err instanceof ApiError ? (err.fields.name ?? err.message) : "Une erreur est survenue.");
          setLoading(false);
        }
      }}
    >
      {error && <FormAlert>{error}</FormAlert>}
      <Input label="Nom de la liste" placeholder="Ex : À voir absolument" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} autoFocus />
      <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#1E1E28] px-4 py-3">
        <span>
          <span className="block text-sm font-medium">Liste publique</span>
          <span className="block text-xs text-[#A1A1AA]">Les membres de tes groupes pourront la voir et la suivre.</span>
        </span>
        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="h-5 w-5 accent-[#FF3B6B]" />
      </label>
      <Button type="submit" loading={loading} disabled={!name.trim()}>Créer la liste</Button>
    </form>
  );
}
