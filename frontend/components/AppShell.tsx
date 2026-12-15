"use client";

import { RequireAuth } from "@/components/AuthProvider";
import BottomNav from "@/components/BottomNav";

/** Mise en page des écrans connectés : protection + barre de navigation basse. */
export default function AppShell({
  children,
  nav = true,
  bleed = false,
}: {
  children: React.ReactNode;
  nav?: boolean;
  /** Contenu pleine largeur sans marge haute (ex. fiche film avec image de fond). */
  bleed?: boolean;
}) {
  return (
    <RequireAuth>
      <main className={`min-h-screen bg-[#08080D] text-white ${nav ? "pb-28" : "pb-10"}`}>
        <div className={`mx-auto flex max-w-md flex-col gap-6 ${bleed ? "" : "px-5 pt-8"}`}>{children}</div>
      </main>
      {nav && <BottomNav />}
    </RequireAuth>
  );
}
