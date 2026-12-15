"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AppShell from "@/components/AppShell";
import { FormAlert } from "@/components/AuthShell";
import { AvatarStack } from "@/components/Avatar";
import Button from "@/components/Button";
import { ChevronRightIcon, PlusIcon, UsersIcon } from "@/components/Icons";
import Input from "@/components/Input";
import MobileHeader from "@/components/MobileHeader";
import Sheet from "@/components/Sheet";
import { EmptyState, ErrorState, Spinner } from "@/components/States";
import { ApiError, api, type GroupSummary } from "@/lib/api";
import { useApi } from "@/lib/useApi";

type SheetKind = "create" | "join" | null;

export default function GroupsClient({ initialSheet }: { initialSheet: SheetKind }) {
  const { data, error, loading, reload } = useApi<{ groups: GroupSummary[] }>("/groups");
  const [sheet, setSheet] = useState<SheetKind>(initialSheet);

  return (
    <AppShell>
      <MobileHeader
        back="/pages/home"
        title="Mes groupes"
        right={
          <button type="button" onClick={() => setSheet("create")} aria-label="Créer un groupe" className="rounded-full p-2 hover:bg-white/10">
            <PlusIcon size={24} />
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3">
        <Button onClick={() => setSheet("create")}>Créer un groupe</Button>
        <Button variant="secondary" onClick={() => setSheet("join")}>Rejoindre</Button>
      </div>

      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.groups.length === 0 && (
        <EmptyState icon={<UsersIcon size={28} />} title="Aucun groupe pour l'instant" text="Crée ton premier groupe et invite tes amis avec le code." />
      )}
      <ul className="flex flex-col gap-2">
        {data?.groups.map((g) => (
          <li key={g.id}>
            <Link href={`/pages/groups/${g.id}`} className="flex items-center gap-4 rounded-2xl bg-[#14141C] p-4 hover:bg-[#1E1E28]">
              <AvatarStack users={g.members} max={3} size={32} extra={g.memberCount - g.members.length} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{g.name}</p>
                <p className="text-xs text-[#A1A1AA]">
                  {g.memberCount} membre{g.memberCount > 1 ? "s" : ""} • {g.toWatchCount} à regarder
                  {g.role === "OWNER" && " • Créateur·rice"}
                </p>
              </div>
              <ChevronRightIcon className="text-[#A1A1AA]" />
            </Link>
          </li>
        ))}
      </ul>

      <Sheet open={sheet === "create"} onClose={() => setSheet(null)} title="Créer un groupe">
        <CreateGroupForm />
      </Sheet>
      <Sheet open={sheet === "join"} onClose={() => setSheet(null)} title="Rejoindre un groupe">
        <JoinGroupForm />
      </Sheet>
    </AppShell>
  );
}

function CreateGroupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { group } = await api.groups.create(name.trim());
      router.push(`/pages/groups/${group.id}?invite=1`);
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields.name ?? err.message) : "Une erreur est survenue.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {error && <FormAlert>{error}</FormAlert>}
      <Input label="Nom du groupe" placeholder="Ex : Soirée Girls" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} autoFocus />
      <Button type="submit" loading={loading} disabled={name.trim().length < 2}>Créer</Button>
    </form>
  );
}

export function JoinGroupForm({ initialCode = "" }: { initialCode?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { group } = await api.groups.join(code.trim());
      router.push(`/pages/groups/${group.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields.code ?? err.message) : "Une erreur est survenue.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {error && <FormAlert>{error}</FormAlert>}
      <Input
        label="Code d'invitation"
        placeholder="Ex : K7PQ2XMA"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
        maxLength={8}
        autoComplete="off"
        autoFocus
        hint="Demande le code à un membre du groupe (bouton « Inviter »)."
      />
      <Button type="submit" loading={loading} disabled={code.length !== 8}>Rejoindre</Button>
    </form>
  );
}
