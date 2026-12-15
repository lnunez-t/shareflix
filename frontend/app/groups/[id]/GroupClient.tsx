"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { FormAlert } from "@/components/AuthShell";
import Avatar, { AvatarStack, GroupAvatar } from "@/components/Avatar";
import Button from "@/components/Button";
import { CameraIcon, CheckIcon, CopyIcon, LogoutIcon, MoreIcon, PlusIcon, RefreshIcon, TrashIcon, UsersIcon } from "@/components/Icons";
import Input from "@/components/Input";
import MediaPicker from "@/components/MediaPicker";
import MobileHeader from "@/components/MobileHeader";
import { MediaRow } from "@/components/MovieCard";
import RatingButton from "@/components/RatingButton";
import Sheet from "@/components/Sheet";
import { EmptyState, ErrorState, Spinner } from "@/components/States";
import Tabs from "@/components/Tabs";
import { ApiError, api, type GroupDetails, type MediaSummary, type Proposal, type ProposalsPage } from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { ACCEPTED_IMAGE_TYPES, prepareImage } from "@/lib/image";
import { useApi } from "@/lib/useApi";

type Tab = "toWatch" | "voted" | "watched";

export default function GroupClient({ id, openInvite }: { id: string; openInvite: boolean }) {
  return (
    <AppShell>
      <GroupContent id={id} openInvite={openInvite} />
    </AppShell>
  );
}

function GroupContent({ id, openInvite }: { id: string; openInvite: boolean }) {
  const group = useApi<{ group: GroupDetails }>(`/groups/${id}`);
  const [tab, setTab] = useState<Tab>("toWatch");
  const proposalsPath = `/groups/${id}/proposals?tab=${tab}`;
  const proposals = useApi<ProposalsPage>(proposalsPath);
  // Pages suivantes (« Voir plus »), rattachées à l'onglet pour lequel elles ont été chargées.
  const [more, setMore] = useState<{ path: string; items: Proposal[]; nextOffset: number | null; loading: boolean }>({
    path: "",
    items: [],
    nextOffset: null,
    loading: false,
  });
  const extra = more.path === proposalsPath ? more.items : [];
  const nextOffset = more.path === proposalsPath && more.items.length ? more.nextOffset : proposals.data?.nextOffset ?? null;
  const shown = [...(proposals.data?.proposals ?? []), ...extra];
  const reloadProposals = () => {
    setMore((m) => ({ ...m, path: "", items: [] }));
    proposals.reload();
  };
  const replace = (p: Proposal) => {
    proposals.mutate((d) => ({ ...d, proposals: d.proposals.map((x) => (x.id === p.id ? p : x)) }));
    setMore((m) => ({ ...m, items: m.items.map((x) => (x.id === p.id ? p : x)) }));
  };
  async function loadMore() {
    if (nextOffset === null) return;
    setMore((m) => ({ ...(m.path === proposalsPath ? m : { path: proposalsPath, items: [], nextOffset: null }), loading: true }));
    try {
      const page = await api.get<ProposalsPage>(`${proposalsPath}&offset=${nextOffset}`);
      setMore((m) => ({ path: proposalsPath, items: [...(m.path === proposalsPath ? m.items : []), ...page.proposals], nextOffset: page.nextOffset, loading: false }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Chargement impossible.");
      setMore((m) => ({ ...m, loading: false }));
    }
  }
  const [sheet, setSheet] = useState<"invite" | "manage" | "propose" | null>(openInvite ? "invite" : null);
  const [selected, setSelected] = useState<Proposal | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (group.loading) return <Spinner />;
  if (group.error) {
    return (
      <>
        <MobileHeader back="/groups" title="Groupe" />
        <ErrorState error={group.error} onRetry={group.error.status === 404 ? undefined : group.reload} />
      </>
    );
  }
  const g = group.data!.group;

  async function vote(p: Proposal, value: -1 | 0 | 1) {
    // Mise à jour optimiste, corrigée par la réponse du serveur.
    const optimistic = { ...p, myVote: value, score: p.score - p.myVote + value } as Proposal;
    replace(optimistic);
    try {
      const { proposal } = await api.groups.vote(id, p.id, value);
      replace(proposal);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Vote impossible.");
      reloadProposals();
    }
  }

  async function propose(m: MediaSummary) {
    const key = `${m.mediaType}-${m.tmdbId}`;
    setBusyKey(key);
    setError(null);
    try {
      await api.groups.propose(id, m.mediaType, m.tmdbId);
      setSheet(null);
      setTab("toWatch");
      reloadProposals();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Proposition impossible.");
      setSheet(null);
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <>
      <MobileHeader
        back="/groups"
        title={g.name}
        subtitle={`${g.members.length} membre${g.members.length > 1 ? "s" : ""}`}
        right={
          <>
            <button type="button" onClick={() => setSheet("invite")} className="rounded-xl border border-[#2A2A36] px-3 py-1.5 text-sm font-semibold hover:bg-white/5">
              Inviter
            </button>
            <button type="button" onClick={() => setSheet("manage")} aria-label="Gérer le groupe" className="rounded-full p-2 hover:bg-white/10">
              <MoreIcon />
            </button>
          </>
        }
      />

      <button type="button" onClick={() => setSheet("manage")} className="flex items-center gap-3 self-start">
        {g.photoUrl && <GroupAvatar group={{ ...g, members: [] }} size={40} />}
        <AvatarStack users={g.members} max={6} size={32} />
      </button>

      {error && <FormAlert>{error}</FormAlert>}

      <Tabs
        tabs={[
          { value: "toWatch", label: "À regarder" },
          { value: "voted", label: "Votés" },
          { value: "watched", label: "Déjà vus" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {proposals.loading && <Spinner />}
      {proposals.error && <ErrorState error={proposals.error} onRetry={proposals.reload} />}
      {proposals.data?.proposals.length === 0 && (
        <EmptyState
          title={tab === "watched" ? "Rien de vu pour l'instant" : tab === "voted" ? "Tu n'as encore voté pour rien" : "Aucune proposition"}
          text={tab === "toWatch" ? "Propose le premier film ou la première série du groupe !" : undefined}
        />
      )}
      <ul className="flex flex-col gap-2">
        {shown.map((p) => (
          <li key={p.id}>
            <MediaRow
              media={p.media}
              subtitle={<>Proposé par {p.proposedBy.name}</>}
              right={
                <div className="flex items-center gap-1">
                  {p.status === "TO_WATCH" && <RatingButton score={p.score} myVote={p.myVote} onVote={(v) => vote(p, v)} />}
                  <button type="button" onClick={() => setSelected(p)} aria-label="Options" className="rounded-full p-1.5 text-[#A1A1AA] hover:bg-white/10 hover:text-white">
                    <MoreIcon size={18} />
                  </button>
                </div>
              }
            />
          </li>
        ))}
      </ul>

      {nextOffset !== null && (
        <Button variant="secondary" onClick={loadMore} loading={more.loading}>Voir plus</Button>
      )}

      <div className="sticky bottom-24 z-20">
        <Button onClick={() => setSheet("propose")}>
          <PlusIcon size={18} /> Proposer un film ou une série
        </Button>
      </div>

      <Sheet open={sheet === "propose"} onClose={() => setSheet(null)} title="Proposer au groupe">
        <MediaPicker onPick={propose} busyKey={busyKey} />
      </Sheet>
      <Sheet open={sheet === "invite"} onClose={() => setSheet(null)} title="Inviter des amis">
        <InvitePanel group={g} onChanged={group.reload} />
      </Sheet>
      <Sheet open={sheet === "manage"} onClose={() => setSheet(null)} title="Le groupe">
        <ManagePanel group={g} onChanged={group.reload} />
      </Sheet>
      <Sheet open={!!selected} onClose={() => setSelected(null)} title={selected?.media.title ?? ""}>
        {selected && (
          <ProposalActions
            groupId={id}
            proposal={selected}
            canDelete={g.role === "OWNER"}
            onDone={() => {
              setSelected(null);
              reloadProposals();
            }}
          />
        )}
      </Sheet>
    </>
  );
}

function InvitePanel({ group, onChanged }: { group: GroupDetails; onChanged: () => void }) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/groups/join?code=${group.inviteCode}`;

  async function copy(text: string, what: "code" | "link") {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-[#A1A1AA]">Partage ce code ou ce lien : toute personne qui l&apos;a peut rejoindre le groupe.</p>
      <div className="flex items-center justify-between rounded-2xl bg-[#1E1E28] px-5 py-4">
        <span className="font-mono text-2xl font-bold tracking-[0.3em]">{group.inviteCode}</span>
        <button type="button" onClick={() => copy(group.inviteCode, "code")} className="flex items-center gap-1.5 text-sm font-semibold text-[#FF3B6B]">
          {copied === "code" ? <CheckIcon /> : <CopyIcon />} {copied === "code" ? "Copié" : "Copier"}
        </button>
      </div>
      <Button onClick={() => copy(link, "link")}>{copied === "link" ? "Lien copié !" : "Copier le lien d'invitation"}</Button>
      {group.role === "OWNER" && (
        <button
          type="button"
          onClick={async () => {
            if (!confirm("Générer un nouveau code ? L'ancien code et l'ancien lien ne fonctionneront plus.")) return;
            await api.groups.regenerateCode(group.id);
            onChanged();
          }}
          className="flex items-center justify-center gap-2 text-sm font-medium text-[#A1A1AA] hover:text-white"
        >
          <RefreshIcon /> Générer un nouveau code
        </button>
      )}
    </div>
  );
}

function ManagePanel({ group, onChanged }: { group: GroupDetails; onChanged: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const [name, setName] = useState(group.name);
  const [error, setError] = useState<string | null>(null);
  const isOwner = group.role === "OWNER";

  async function run(action: () => Promise<unknown>, after?: () => void) {
    setError(null);
    try {
      await action();
      if (after) after();
      else onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action impossible.");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {error && <FormAlert>{error}</FormAlert>}
      {isOwner && <GroupPhotoEditor group={group} onChanged={onChanged} onError={setError} />}
      {isOwner && (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => api.groups.rename(group.id, name.trim()));
          }}
        >
          <div className="flex-1">
            <Input label="Nom du groupe" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} />
          </div>
          <button type="submit" disabled={name.trim() === group.name || name.trim().length < 2} className="mb-0.5 h-13 rounded-2xl bg-[#1E1E28] px-4 text-sm font-semibold disabled:opacity-40">
            OK
          </button>
        </form>
      )}

      <div>
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><UsersIcon size={16} /> Membres</p>
        <ul className="flex flex-col gap-1">
          {group.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/5">
              <Link href={m.id === user?.id ? "/profile" : `/users/${m.id}`} className="flex flex-1 items-center gap-3">
                <Avatar user={m} size={34} />
                <span className="text-sm">{m.name}{m.id === user?.id && " (toi)"}</span>
                {m.role === "OWNER" && <span className="rounded-full bg-[#8B2CFF]/20 px-2 py-0.5 text-[10px] font-semibold text-[#D4B5FF]">Créateur·rice</span>}
              </Link>
              {isOwner && m.id !== user?.id && (
                <button
                  type="button"
                  aria-label={`Retirer ${m.name}`}
                  onClick={() => confirm(`Retirer ${m.name} du groupe ?`) && run(() => api.groups.removeMember(group.id, m.id))}
                  className="rounded-full p-1.5 text-[#A1A1AA] hover:bg-white/10 hover:text-[#FF3B6B]"
                >
                  <TrashIcon size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-2 border-t border-[#2A2A36] pt-4">
        <button
          type="button"
          onClick={() => confirm("Quitter ce groupe ?") && run(() => api.groups.leave(group.id), () => router.replace("/groups"))}
          className="flex items-center gap-2 rounded-xl px-2 py-2.5 text-sm font-medium text-[#FF8FA8] hover:bg-white/5"
        >
          <LogoutIcon /> Quitter le groupe
        </button>
        {isOwner && (
          <button
            type="button"
            onClick={() =>
              confirm("Supprimer définitivement le groupe et toutes ses propositions ?") &&
              run(() => api.groups.remove(group.id), () => router.replace("/groups"))
            }
            className="flex items-center gap-2 rounded-xl px-2 py-2.5 text-sm font-medium text-[#FF3B6B] hover:bg-white/5"
          >
            <TrashIcon /> Supprimer le groupe
          </button>
        )}
      </div>
    </div>
  );
}

function GroupPhotoEditor({ group, onChanged, onError }: { group: GroupDetails; onChanged: () => void; onError: (message: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    onError(null);
    try {
      await action();
      onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-4">
      <GroupAvatar group={group} size={40} max={3} />
      <div className="flex flex-col items-start gap-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="flex items-center gap-2 text-sm font-semibold text-[#FF3B6B] disabled:opacity-50"
        >
          <CameraIcon size={16} /> {busy ? "Envoi…" : group.photoUrl ? "Changer la photo" : "Ajouter une photo"}
        </button>
        {group.photoUrl && !busy && (
          <button
            type="button"
            onClick={() => confirm("Retirer la photo du groupe ?") && run(() => api.groups.deletePhoto(group.id))}
            className="text-xs text-[#A1A1AA] hover:text-[#FF3B6B]"
          >
            Retirer la photo
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) run(async () => api.groups.uploadPhoto(group.id, await prepareImage(file)));
        }}
      />
    </div>
  );
}

function ProposalActions({
  groupId,
  proposal,
  canDelete,
  onDone,
}: {
  groupId: string;
  proposal: Proposal;
  canDelete: boolean;
  onDone: () => void;
}) {
  const { user } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const watched = proposal.status === "WATCHED";

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action impossible.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {error && <FormAlert>{error}</FormAlert>}
      <p className="text-sm text-[#A1A1AA]">
        Proposé par {proposal.proposedBy.name} • {proposal.upvotes} pour, {proposal.downvotes} contre
      </p>
      <Link href={`/movie/${proposal.media.mediaType}-${proposal.media.tmdbId}`} className="rounded-2xl bg-[#1E1E28] px-4 py-3.5 text-sm font-medium hover:bg-[#2A2A36]">
        Voir la fiche
      </Link>
      <button
        type="button"
        onClick={() => run(() => api.groups.setStatus(groupId, proposal.id, watched ? "TO_WATCH" : "WATCHED"))}
        className="rounded-2xl bg-[#1E1E28] px-4 py-3.5 text-left text-sm font-medium hover:bg-[#2A2A36]"
      >
        {watched ? "Remettre dans « À regarder »" : "Marquer comme vu par le groupe"}
      </button>
      {(canDelete || proposal.proposedBy.id === user?.id) && (
        <button
          type="button"
          onClick={() => confirm("Retirer cette proposition ?") && run(() => api.groups.deleteProposal(groupId, proposal.id))}
          className="rounded-2xl bg-[#1E1E28] px-4 py-3.5 text-left text-sm font-medium text-[#FF3B6B] hover:bg-[#2A2A36]"
        >
          Retirer la proposition
        </button>
      )}
    </div>
  );
}
