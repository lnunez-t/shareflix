"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { FormAlert } from "@/components/AuthShell";
import Button from "@/components/Button";
import { useLiveNotifications } from "@/components/NotificationsProvider";
import Avatar from "@/components/Avatar";
import { BellIcon } from "@/components/Icons";
import MobileHeader from "@/components/MobileHeader";
import Poster from "@/components/Poster";
import { EmptyState, ErrorState, Spinner } from "@/components/States";
import { ApiError, api, type Notification, type NotificationsPage } from "@/lib/api";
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
    case "LIST_FOLLOW":
      return <>suit ta liste <b>{n.list?.name ?? "une liste"}</b></>;
  }
}

function hrefFor(n: Notification) {
  if (n.type === "LIST_FOLLOW") return n.list ? `/lists/${n.list.id}` : "#";
  if (n.type === "MEMBER_JOINED" || n.type === "PROPOSAL" || n.type === "VOTE") return n.group ? `/groups/${n.group.id}` : "#";
  return n.media ? mediaHref(n.media.mediaType, n.media.tmdbId) : "#";
}

function NotificationsContent() {
  const { data, error, loading, reload } = useApi<NotificationsPage>("/me/notifications");
  const { arrivals } = useLiveNotifications();
  const [now, setNow] = useState(() => Date.now());
  // Pages suivantes, chargées à la demande (« Voir plus »).
  const [older, setOlder] = useState<{ items: Notification[]; cursor: string | null; loading: boolean; error: string | null }>({
    items: [],
    cursor: null,
    loading: false,
    error: null,
  });

  // Une nouvelle notification arrive pendant la visite : on recharge depuis le début.
  useEffect(() => {
    if (!arrivals) return;
    setOlder({ items: [], cursor: null, loading: false, error: null });
    setNow(Date.now());
    reload();
  }, [arrivals, reload]);

  // Ouvrir la page marque tout comme lu (les non-lus restent surlignés pendant cette visite).
  useEffect(() => {
    if (data?.notifications.some((n) => !n.read)) api.me.markNotificationsRead().catch(() => {});
  }, [data]);

  const items = [...(data?.notifications ?? []), ...older.items];
  const cursor = older.items.length ? older.cursor : data?.nextCursor ?? null;

  async function loadMore() {
    if (!cursor) return;
    setOlder((o) => ({ ...o, loading: true, error: null }));
    try {
      const page = await api.get<NotificationsPage>(`/me/notifications?cursor=${encodeURIComponent(cursor)}`);
      setOlder((o) => ({ items: [...o.items, ...page.notifications], cursor: page.nextCursor, loading: false, error: null }));
    } catch (err) {
      setOlder((o) => ({ ...o, loading: false, error: err instanceof ApiError ? err.message : "Chargement impossible." }));
    }
  }

  return (
    <>
      <MobileHeader back="/home" title="Notifications" />
      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data?.notifications.length === 0 && (
        <EmptyState icon={<BellIcon size={28} />} title="Rien de neuf" text="Tu seras prévenu·e quand tes amis proposeront ou voteront pour un titre." />
      )}
      <ul className="flex flex-col gap-1">
        {items.map((n) => (
          <li key={n.id}>
            <Link href={hrefFor(n)} className={`flex items-center gap-3 rounded-2xl p-3 hover:bg-white/5 ${n.read ? "" : "bg-[#8B2CFF]/10"}`}>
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
        ))}
      </ul>
      {older.error && <FormAlert>{older.error}</FormAlert>}
      {cursor && (
        <Button variant="secondary" onClick={loadMore} loading={older.loading}>Voir plus</Button>
      )}
    </>
  );
}
