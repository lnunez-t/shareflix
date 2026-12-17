"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import VerifyEmailBanner from "@/components/VerifyEmailBanner";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { useLiveNotifications } from "@/components/NotificationsProvider";
import { AvatarStack, GroupAvatar } from "@/components/Avatar";
import FloatingActionButton from "@/components/FloatingActionButton";
import { BellIcon, ChevronRightIcon, HeartIcon, PlusIcon, SearchIcon, UsersIcon } from "@/components/Icons";
import { MediaRow } from "@/components/MovieCard";
import Sheet from "@/components/Sheet";
import { EmptyState, ErrorState, SectionHeader, Spinner } from "@/components/States";
import type { GroupSummary, Proposal } from "@/lib/api";
import { useApi } from "@/lib/useApi";

type Home = {
  groups: GroupSummary[];
  toWatch: (Proposal & { group: { id: string; name: string } })[];
  unreadNotifications: number;
};

export default function HomePage() {
  return (
    <AppShell>
      <HomeContent />
    </AppShell>
  );
}

function HomeContent() {
  const { user } = useAuth();
  const router = useRouter();
  const { data, error, loading, reload } = useApi<Home>("/me/home");
  const live = useLiveNotifications();
  const [actionsOpen, setActionsOpen] = useState(false);
  const [now] = useState(() => Date.now());

  const firstName = user?.name.split(" ")[0] ?? "";
  const daysLeft = user ? Math.ceil((new Date(user.passwordExpiresAt).getTime() - now) / 86_400_000) : 99;

  return (
    <>
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Salut {firstName} 👋</h1>
          <p className="mt-0.5 text-sm text-[#A1A1AA]">Prêt·e pour une bonne soirée ?</p>
        </div>
        <Link href="/notifications" aria-label="Notifications" className="relative rounded-full p-2 hover:bg-white/10">
          <BellIcon />
          {!!(live.unread ?? data?.unreadNotifications) && (
            <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-[#FF3B6B] ring-2 ring-[#08080D]" />
          )}
        </Link>
      </header>

      <VerifyEmailBanner />

      {daysLeft <= 14 && (
        <Link href="/profile/settings" className="rounded-2xl border border-[#F5A524]/40 bg-[#F5A524]/10 px-4 py-3 text-sm text-[#F5C46B]">
          Ton mot de passe expire dans {Math.max(0, daysLeft)} jour{daysLeft > 1 ? "s" : ""}. Change-le dès maintenant →
        </Link>
      )}

      {loading && <Spinner />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {data && (
        <>
          <section className="flex flex-col gap-3">
            <SectionHeader
              title="Mes groupes"
              action={<Link href="/groups" className="text-sm font-medium text-[#FF3B6B]">Voir tout</Link>}
            />
            {data.groups.length === 0 ? (
              <EmptyState
                icon={<UsersIcon size={28} />}
                title="Pas encore de groupe"
                text="Crée un groupe avec tes amis ou rejoins-en un avec un code d'invitation."
                action={
                  <div className="flex gap-4">
                    <Link href="/groups?new=1" className="text-sm font-semibold text-[#FF3B6B]">Créer</Link>
                    <Link href="/groups?join=1" className="text-sm font-semibold text-[#FF3B6B]">Rejoindre</Link>
                  </div>
                }
              />
            ) : (
              <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                {data.groups.map((g) => (
                  <Link
                    key={g.id}
                    href={`/groups/${g.id}`}
                    className="flex w-32 flex-shrink-0 flex-col items-center gap-2 rounded-2xl bg-[#14141C] p-3 text-center hover:bg-[#1E1E28]"
                  >
                    <GroupAvatar group={g} max={3} size={30} />
                    <p className="w-full truncate text-sm font-semibold">{g.name}</p>
                    <p className="text-xs text-[#A1A1AA]">{g.memberCount} membre{g.memberCount > 1 ? "s" : ""}</p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <SectionHeader title="À regarder ensemble" />
            {data.toWatch.length === 0 ? (
              <EmptyState
                icon={<SearchIcon size={28} />}
                title="Rien à l'affiche"
                text="Propose un film ou une série à l'un de tes groupes pour que tes amis puissent liker ta proposition."
              />
            ) : (
              <ul className="flex flex-col gap-2">
                {data.toWatch.map((p) => (
                  <li key={p.id}>
                    <MediaRow
                      media={p.media}
                      subtitle={
                        <div className="flex items-center gap-2">
                          <AvatarStack users={p.likers} max={3} size={20} extra={Math.max(0, p.likes - p.likers.length)} />
                          <Link href={`/groups/${p.group.id}`} className="truncate hover:text-white">
                            {p.group.name}
                          </Link>
                        </div>
                      }
                      right={
                        <Link
                          href={`/groups/${p.group.id}`}
                          aria-label={`${p.likes} like${p.likes > 1 ? "s" : ""}, ouvrir le groupe`}
                          className={`flex h-7 min-w-7 items-center justify-center gap-1 rounded-full px-2 text-xs font-bold ${
                            p.likes > 0 ? "bg-[#FF3B6B] text-white" : "bg-[#2A2A36] text-[#A1A1AA]"
                          }`}
                        >
                          <HeartIcon size={12} filled={p.likes > 0} />
                          {p.likes}
                        </Link>
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <FloatingActionButton label="Nouvelle action" onClick={() => setActionsOpen(true)} />
      <Sheet open={actionsOpen} onClose={() => setActionsOpen(false)} title="Que veux-tu faire ?">
        <div className="flex flex-col gap-2">
          {[
            { label: "Proposer un film ou une série", href: "/search", icon: <SearchIcon size={20} /> },
            { label: "Créer un groupe", href: "/groups?new=1", icon: <PlusIcon /> },
            { label: "Rejoindre un groupe", href: "/groups?join=1", icon: <UsersIcon /> },
          ].map((a) => (
            <button
              key={a.href}
              type="button"
              onClick={() => router.push(a.href)}
              className="flex items-center gap-3 rounded-2xl bg-[#1E1E28] px-4 py-3.5 text-left text-sm font-medium hover:bg-[#2A2A36]"
            >
              <span className="text-[#FF3B6B]">{a.icon}</span>
              <span className="flex-1">{a.label}</span>
              <ChevronRightIcon className="text-[#A1A1AA]" />
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
