"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import Avatar from "@/components/Avatar";
import ListRow from "@/components/ListRow";
import MobileHeader from "@/components/MobileHeader";
import { RecentActivity, StatsRow } from "@/components/ProfileStats";
import { ErrorState, SectionHeader, Spinner } from "@/components/States";
import type { Activity, MediaSummary, PublicUser, Stats } from "@/lib/api";
import { useApi } from "@/lib/useApi";

type Data = {
  user: PublicUser & { bio: string | null };
  stats: Stats;
  recent: Activity[];
  lists: { id: string; name: string; itemCount: number; preview: MediaSummary[]; following: boolean }[];
};

/** Profil d'un membre de mes groupes (le serveur refuse les autres). */
export default function UserClient({ id }: { id: string }) {
  return (
    <AppShell>
      <UserContent id={id} />
    </AppShell>
  );
}

function UserContent({ id }: { id: string }) {
  const { user: me } = useAuth();
  const router = useRouter();
  const isMe = me?.id === id;
  const { data, error, loading, reload } = useApi<Data>(isMe ? null : `/users/${id}`);

  useEffect(() => {
    if (isMe) router.replace("/pages/profile");
  }, [isMe, router]);

  if (isMe || loading) return <Spinner />;
  if (error || !data) {
    return (
      <>
        <MobileHeader back title="Profil" />
        {error && <ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} />}
      </>
    );
  }

  return (
    <>
      <MobileHeader back />
      <div className="flex items-center gap-5">
        <Avatar user={data.user} size={80} />
        <div className="min-w-0">
          <p className="truncate text-xl font-bold">{data.user.name}</p>
          <p className="truncate text-sm text-[#A1A1AA]">@{data.user.username}</p>
          {data.user.bio && <p className="mt-1 text-sm text-[#C4C4CC]">{data.user.bio}</p>}
        </div>
      </div>
      <StatsRow stats={data.stats} />
      <section className="flex flex-col gap-3">
        <SectionHeader title="Listes publiques" />
        {data.lists.length === 0 ? (
          <p className="text-sm text-[#A1A1AA]">Aucune liste publique.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.lists.map((l) => (
              <li key={l.id}>
                <ListRow list={{ ...l, isPublic: true }} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <RecentActivity recent={data.recent} empty="Rien de vu récemment." />
    </>
  );
}
