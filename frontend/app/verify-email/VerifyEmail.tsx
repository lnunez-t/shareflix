"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import AuthShell, { FormAlert } from "@/components/AuthShell";
import { CheckIcon } from "@/components/Icons";
import { ApiError, authApi } from "@/lib/api";

type Status = "checking" | "success" | "error";

export default function VerifyEmail({ token }: { token: string | null }) {
  const { user, setUser } = useAuth();
  const [status, setStatus] = useState<Status>(token ? "checking" : "error");
  const [message, setMessage] = useState(token ? "" : "Lien incomplet. Ouvre le lien reçu par e-mail.");
  const sent = useRef(false);

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true; // une seule tentative (le lien est à usage unique)
    window.history.replaceState(null, "", "/verify-email"); // retire le token de la barre d'adresse
    authApi
      .verifyEmail(token)
      .then(() => setStatus("success"))
      .catch((err) => {
        setStatus("error");
        setMessage(err instanceof ApiError ? err.message : "Une erreur est survenue.");
      });
  }, [token]);

  useEffect(() => {
    if (status === "success" && user && !user.emailVerified) setUser({ ...user, emailVerified: true });
  }, [status, user, setUser]);

  const next = user ? { href: "/home", label: "Aller à l'accueil" } : { href: "/login", label: "Se connecter" };

  return (
    <AuthShell backHref={next.href}>
      <div className="flex flex-col items-center gap-4 text-center">
        {status === "checking" && (
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2A2A36] border-t-[#FF3B6B]" />
        )}
        {status === "success" && (
          <>
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#FF3B6B] to-[#8B2CFF]">
              <CheckIcon size={30} className="text-white" />
            </span>
            <h1 className="text-2xl font-bold">Adresse confirmée !</h1>
            <p className="text-sm text-[#A1A1AA]">Merci, ton adresse e-mail est bien vérifiée.</p>
          </>
        )}
        {status === "error" && (
          <>
            <h1 className="text-2xl font-bold">Lien non valide</h1>
            <FormAlert>{message}</FormAlert>
            {user && <p className="text-sm text-[#A1A1AA]">Tu peux demander un nouveau lien depuis l&apos;accueil.</p>}
          </>
        )}
        {status !== "checking" && (
          <Link href={next.href} className="text-sm font-semibold text-[#FF3B6B] hover:underline">{next.label}</Link>
        )}
      </div>
    </AuthShell>
  );
}
