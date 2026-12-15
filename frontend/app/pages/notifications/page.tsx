"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import Avatar from "@/components/Avatar";
import { BellIcon } from "@/components/Icons";
import MobileHeader from "@/components/MobileHeader";
import Poster from "@/components/Poster";
import { EmptyState, ErrorState, Spinner } from "@/components/States";
import { api, type Notification } from "@/lib/api";
import { mediaHref, timeAgo } from "@/lib/media";
import { useApi } from "@/lib/useApi";

export default function NotificationsPage() {
  return (
    <AppShell>
      <NotificationsContent />
    </AppShell>
  );
}

function describe(n: Notification) {
  const title = n.media?.title ?? "un titre";
  const group = n.group?.name ?? "un groupe";
  switch (n.type) {
    case "PROPOSAL":
      return <>a proposé <b>{title}</b> dans <b>{group}</b></>;
    case "VOTE":
      return <>a voté pour <b>{title}</b> dans <b>{group}</b></>;
    case "MEMBER_JOINED":
      return <>a rejoint <b>{group}</b></>;
    case "REVIEW":
      return <>a donné son avis sur <b>{title}</b></>;
  }
}

function NotificationsContent() {
  const { data, error, loading, reload } = useApi<{ notifications: Notification[] }>("/me/notifications");
  const [now] = useState(() => Date.now());

  // Ouvrir la page marque tout comme lu (les non-lus restent surlignés pendant cette visite).
  useEffect(() => {
    if (data?.notifications.some((n) => !n.read)) api.me.markNotificationsRead().catch(() => {});
  }, [data]);

  return (
    <>
      <MobileHeader back="/pages/home" title="Notifications" />
      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.notifications.length === 0 && (
        <EmptyState icon={<BellIcon size={28} />} title="Rien de neuf" text="Tu seras prévenu·e quand tes amis proposeront ou voteront pour un titre." />
      )}
      <ul className="flex flex-col gap-1">
        {data?.notifications.map((n) => {
          const href = n.type === "MEMBER_JOINED" || n.type === "PROPOSAL" || n.type === "VOTE"
            ? (n.group ? `/pages/groups/${n.group.id}` : "#")
            : n.media ? mediaHref(n.media.mediaType, n.media.tmdbId) : "#";
          return (
            <li key={n.id}>
              <Link href={href} className={`flex items-center gap-3 rounded-2xl p-3 hover:bg-white/5 ${n.read ? "" : "bg-[#8B2CFF]/10"}`}>
                <Avatar user={n.actor} size={42} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug text-[#C4C4CC]">
                    <span className="font-semibold text-white">{n.actor.name}</span> {describe(n)}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B6B76]">{timeAgo(n.createdAt, now)}</p>
                </div>
                {n.media && <Poster path={n.media.posterPath} title={n.media.title} className="w-10 flex-shrink-0 rounded-lg" sizes="40px" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
