"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AuthShell, { FormAlert } from "@/components/AuthShell";
import Button from "@/components/Button";
import { ArrowLeftIcon, CheckIcon, MailIcon, RefreshIcon } from "@/components/Icons";
import Input from "@/components/Input";
import { ApiError, authApi } from "@/lib/api";

const RESEND_COOLDOWN = 60;

function BackToLogin() {
  return (
    <Link
      href="/pages/login"
      className="flex h-13 w-full items-center justify-center gap-3 rounded-2xl bg-[#14141C] font-medium text-white hover:bg-[#1E1E28]"
    >
      <ArrowLeftIcon size={18} /> Retour à la connexion
    </Link>
  );
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send(target: string) {
    setError(null);
    setLoading(true);
    try {
      await authApi.forgotPassword(target);
      setSentTo(target);
      setCooldown(RESEND_COOLDOWN);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Adresse e-mail invalide.");
      return;
    }
    send(email.trim());
  }

  if (sentTo) {
    return (
      <AuthShell backHref="/pages/login">
        <div className="text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#FF3B6B] to-[#8B2CFF]">
            <MailIcon size={36} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold">Vérifiez votre e-mail</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#A1A1AA]">
            Si un compte existe, nous venons d&apos;envoyer un lien de réinitialisation à :
          </p>
          <p className="mt-2 break-all font-semibold text-[#FF3B6B]">{sentTo}</p>
          <p className="mt-2 text-xs text-[#A1A1AA]">Le lien est valable 30 minutes et ne fonctionne qu&apos;une fois.</p>
        </div>

        <div className="rounded-2xl border border-[#2A2A36] bg-[#14141C] p-5">
          <p className="mb-3 text-sm font-semibold">Vous ne trouvez pas l&apos;e-mail ?</p>
          <ul className="flex flex-col gap-2 text-sm text-[#A1A1AA]">
            {[
              "Vérifiez dans vos spams ou courriers indésirables.",
              "L'e-mail peut prendre quelques minutes pour arriver.",
              "Assurez-vous d'avoir entré la bonne adresse.",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <CheckIcon className="mt-0.5 flex-shrink-0" /> {t}
              </li>
            ))}
          </ul>
          {error && <div className="mt-3"><FormAlert>{error}</FormAlert></div>}
          <button
            type="button"
            onClick={() => send(sentTo)}
            disabled={cooldown > 0 || loading}
            className="mt-4 flex items-center gap-2 text-sm font-medium text-[#FF3B6B] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-[#A1A1AA] disabled:no-underline"
          >
            <RefreshIcon /> {cooldown > 0 ? `Renvoyer l'e-mail (${cooldown}s)` : "Renvoyer l'e-mail"}
          </button>
        </div>

        <BackToLogin />
      </AuthShell>
    );
  }

  return (
    <AuthShell backHref="/pages/login">
      <div className="text-center">
        <h1 className="text-3xl font-bold leading-tight">Réinitialisation du mot de passe</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#A1A1AA]">
          Pas de panique ! Entrez votre adresse e-mail et nous vous enverrons un lien pour réinitialiser votre mot de passe.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
        {error && <FormAlert>{error}</FormAlert>}
        <Input label="Adresse e-mail" icon={<MailIcon />} type="email" placeholder="exemple@email.com"
          autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
        <Button type="submit" loading={loading} disabled={!email}>
          Envoyer le lien de réinitialisation
        </Button>
      </form>

      <div className="flex items-center gap-4 text-xs text-[#A1A1AA]">
        <div className="h-px flex-1 bg-[#2A2A36]" /> OU <div className="h-px flex-1 bg-[#2A2A36]" />
      </div>
      <BackToLogin />
    </AuthShell>
  );
}
