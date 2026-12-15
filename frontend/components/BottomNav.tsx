"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, ListIcon, SearchIcon, UserIcon } from "@/components/Icons";

const ITEMS = [
  { href: "/pages/home", label: "Accueil", icon: HomeIcon, match: ["/pages/home", "/pages/groups", "/pages/notifications"] },
  { href: "/pages/search", label: "Recherche", icon: SearchIcon, match: ["/pages/search", "/pages/movie"] },
  { href: "/pages/lists", label: "Mes listes", icon: ListIcon, match: ["/pages/lists"] },
  { href: "/pages/profile", label: "Profil", icon: UserIcon, match: ["/pages/profile", "/pages/users"] },
];

export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#1E1E28] bg-[#08080D]/95 backdrop-blur">
      <ul className="mx-auto flex max-w-md justify-around px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2">
        {ITEMS.map(({ href, label, icon: Icon, match }) => {
          const active = match.some((m) => pathname.startsWith(m));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 px-3 py-1 text-[11px] font-medium ${
                  active ? "text-[#FF3B6B]" : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                <Icon size={22} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
