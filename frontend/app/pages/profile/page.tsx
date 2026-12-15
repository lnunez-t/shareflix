"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import Avatar from "@/components/Avatar";
import { CameraIcon, CheckIcon, PencilIcon, SettingsIcon, TrashIcon, XIcon } from "@/components/Icons";
import { RecentActivity, StatsRow } from "@/components/ProfileStats";
import { ErrorState, Spinner } from "@/components/States";
import { ApiError, api, type Activity, type Profile, type Stats } from "@/lib/api";
import { ACCEPTED_IMAGE_TYPES, prepareImage } from "@/lib/image";
import { useApi } from "@/lib/useApi";
import { normalizeUsername, usernameError } from "@/lib/username";

export default function ProfilePage() {
  return (
    <AppShell>
      <ProfileContent />
    </AppShell>
  );
}

type ProfileData = { profile: Profile; stats: Stats; recent: Activity[] };

function ProfileContent() {
  const { data, error, loading, reload, mutate } = useApi<ProfileData>("/me/profile");
  const { user, setUser } = useAuth();

  if (loading) return <Spinner />;
  if (error || !data) return error ? <ErrorState error={error} onRetry={reload} /> : null;
  const { profile, stats, recent } = data;

  /** Met à jour la page et l'utilisateur connecté (affiché ailleurs dans l'app). */
  function patch(changes: Partial<Profile>) {
    mutate((d) => ({ ...d, profile: { ...d.profile, ...changes } }));
    if (user) setUser({ ...user, ...changes });
  }

  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Profil</h1>
        <Link href="/pages/profile/settings" aria-label="Paramètres" className="rounded-full p-2 hover:bg-white/10">
          <SettingsIcon />
        </Link>
      </header>

      <div className="flex items-center gap-5">
        <AvatarEditor profile={profile} onChange={(avatarUrl) => patch({ avatarUrl })} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-bold">{profile.name}</p>
          <UsernameEditor username={profile.username} onChange={(username) => patch({ username })} />
          <p className="truncate text-xs text-[#71717A]">{profile.email}</p>
          {profile.bio ? (
            <p className="mt-2 text-sm text-[#C4C4CC]">{profile.bio}</p>
          ) : (
            <Link href="/pages/profile/settings" className="mt-2 block text-sm font-medium text-[#FF3B6B]">Ajouter une bio</Link>
          )}
        </div>
      </div>

      <StatsRow stats={stats} />
      <RecentActivity recent={recent} empty="Marque des films et séries comme « vus » pour les retrouver ici." />
    </>
  );
}

function AvatarEditor({ profile, onChange }: { profile: Profile; onChange: (avatarUrl: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const { avatarUrl } = await api.me.uploadAvatar(await prepareImage(file));
      onChange(avatarUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Envoi impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm("Retirer ta photo de profil ?")) return;
    setBusy(true);
    setError(null);
    try {
      await api.me.deleteAvatar();
      onChange(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Suppression impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-shrink-0 flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label={profile.avatarUrl ? "Changer la photo de profil" : "Ajouter une photo de profil"}
        className="group relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B2CFF]"
      >
        <Avatar user={profile} size={88} />
        <span className="absolute -right-0.5 -bottom-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#FF3B6B] to-[#8B2CFF] text-white ring-4 ring-[#08080D]">
          {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <CameraIcon size={15} />}
        </span>
      </button>
      {profile.avatarUrl && !busy && (
        <button type="button" onClick={remove} className="flex items-center gap-1 text-[11px] text-[#A1A1AA] hover:text-[#FF3B6B]">
          <TrashIcon size={11} /> Retirer
        </button>
      )}
      {error && <p role="alert" className="max-w-24 text-center text-[11px] text-[#FF3B6B]">{error}</p>}
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
    </div>
  );
}

function UsernameEditor({ username, onChange }: { username: string; onChange: (username: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(username);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setValue(username);
          setError(null);
          setEditing(true);
        }}
        className="group flex max-w-full items-center gap-1.5 text-sm text-[#A1A1AA] hover:text-white"
        aria-label="Modifier le pseudo"
      >
        <span className="truncate">@{username}</span>
        <PencilIcon size={13} className="flex-shrink-0 opacity-60 group-hover:opacity-100" />
      </button>
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const next = normalizeUsername(value);
    if (next === username) return setEditing(false);
    const err = usernameError(next);
    if (err) return setError(err);
    setBusy(true);
    setError(null);
    try {
      const { profile } = await api.me.updateProfile({ username: next });
      onChange(profile.username);
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.fields.username ?? err.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="my-1 flex flex-col gap-1" noValidate>
      <div className="flex items-center gap-1">
        <label className={`flex h-9 min-w-0 flex-1 items-center rounded-xl border bg-[#1E1E28] px-2.5 text-sm focus-within:border-[#8B2CFF] ${error ? "border-[#FF3B6B]" : "border-[#2A2A36]"}`}>
          <span className="text-[#A1A1AA]">@</span>
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
            maxLength={21}
            autoCapitalize="none"
            autoComplete="username"
            spellCheck={false}
            aria-label="Nouveau pseudo"
            aria-invalid={!!error}
            className="min-w-0 flex-1 bg-transparent text-white outline-none"
          />
        </label>
        <button type="submit" disabled={busy} aria-label="Enregistrer le pseudo" className="rounded-full p-2 text-[#4ADE80] hover:bg-white/10 disabled:opacity-40">
          {busy ? <span className="block h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <CheckIcon size={16} />}
        </button>
        <button type="button" onClick={() => setEditing(false)} aria-label="Annuler" className="rounded-full p-2 text-[#A1A1AA] hover:bg-white/10">
          <XIcon size={16} />
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-[#FF3B6B]">{error}</p>}
    </form>
  );
}
