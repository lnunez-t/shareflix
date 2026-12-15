"use client";

import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { MailIcon } from "@/components/Icons";
import { ApiError, authApi } from "@/lib/api";

/** Rappel tant que l'adresse e-mail n'est pas confirmée, avec renvoi du lien. */
export default function VerifyEmailBanner() {
  const { user, setUser } = useAuth();
  const [state, setState] = useState<{ busy: boolean; message: string | null }>({ busy: false, message: null });
  if (!user || user.emailVerified) return null;

  async function resend() {
    setState({ busy: true, message: null });
    try {
      const { alreadyVerified } = await authApi.resendVerification();
      if (alreadyVerified) return setUser({ ...user!, emailVerified: true });
      setState({ busy: false, message: `Lien envoyé à ${user!.email}.` });
    } catch (err) {
      setState({ busy: false, message: err instanceof ApiError ? err.message : "Envoi impossible." });
    }
  }

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[#8B2CFF]/40 bg-[#8B2CFF]/10 px-4 py-3 text-sm text-[#D4B5FF]">
      <MailIcon className="mt-0.5 flex-shrink-0" />
      <div className="flex flex-col gap-1">
        <p>Confirme ton adresse e-mail grâce au lien qu&apos;on t&apos;a envoyé.</p>
        {state.message ? (
          <p className="text-xs text-[#C4C4CC]">{state.message}</p>
        ) : (
          <button type="button" onClick={resend} disabled={state.busy} className="self-start text-xs font-semibold text-white underline disabled:opacity-50">
            {state.busy ? "Envoi…" : "Renvoyer le lien"}
          </button>
        )}
      </div>
    </div>
  );
}
