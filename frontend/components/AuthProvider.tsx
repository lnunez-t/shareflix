"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi, type User } from "@/lib/api";
import { clearSessionHint } from "@/lib/session";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authApi
      .me()
      .then(({ user }) => setUser(user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => {});
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, loading, setUser, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
  return ctx;
}

function FullPageSpinner() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#08080D]">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2A2A36] border-t-[#FF3B6B]" />
    </main>
  );
}

/** Pages réservées aux visiteurs (accueil, inscription) : un utilisateur connecté part sur la home. */
export function RedirectIfAuthenticated({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) router.replace("/home");
  }, [loading, user, router]);

  if (loading || user) return <FullPageSpinner />;
  return <>{children}</>;
}

/** Redirige vers la connexion si l'utilisateur n'est pas authentifié.
 *  (Confort d'affichage uniquement : la vraie protection est faite par l'API.) */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      clearSessionHint();
      router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [loading, user, router]);

  if (loading || !user) return <FullPageSpinner />;
  return <>{children}</>;
}
