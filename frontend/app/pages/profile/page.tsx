"use client";

import Link from "next/link";
import AppShell from "@/components/AppShell";
import Avatar from "@/components/Avatar";
import { SettingsIcon } from "@/components/Icons";
import { RecentActivity, StatsRow } from "@/components/ProfileStats";
import { ErrorState, Spinner } from "@/components/States";
import type { Activity, Profile, Stats } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function ProfilePage() {
  return (
    <AppShell>
      <ProfileContent />
    </AppShell>
  );
}

function ProfileContent() {
  const { data, error, loading, reload } = useApi<{ profile: Profile; stats: Stats; recent: Activity[] }>("/me/profile");

  if (loading) return <Spinner />;
  if (error || !data) return error ? <ErrorState error={error} onRetry={reload} /> : null;
  const { profile, stats, recent } = data;

  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Profil</h1>
        <Link href="/pages/profile/settings" aria-label="Paramètres" className="rounded-full p-2 hover:bg-white/10">
          <SettingsIcon />
        </Link>
      </header>

      <div className="flex items-center gap-5">
        <Avatar user={profile} size={88} />
        <div className="min-w-0">
          <p className="truncate text-xl font-bold">{profile.name}</p>
          <p className="truncate text-sm text-[#A1A1AA]">{profile.email}</p>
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
