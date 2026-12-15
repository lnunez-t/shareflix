"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AuthShell, { FormAlert } from "@/components/AuthShell";
import Button from "@/components/Button";
import { CheckIcon, DevicesIcon, LockIcon, ShieldCheckIcon } from "@/components/Icons";
import Input from "@/components/Input";
import PasswordStrength from "@/components/PasswordStrength";
import { ApiError, authApi } from "@/lib/api";
import { checkPassword, PASSWORD_RULES } from "@/lib/passwordPolicy";

const STORAGE_KEY = "sf_reset_token";

type Status = "checking" | "invalid" | "form" | "success";

export default function ResetPasswordForm({ token: urlToken, expired }: { token: string | null; expired: boolean }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Le token est retiré de la barre d'adresse (historique, captures d'écran…) et gardé
  // uniquement le temps de l'onglet, pour survivre à un rechargement.
  useEffect(() => {
    let t = urlToken;
    if (t) {
      sessionStorage.setItem(STORAGE_KEY, t);
      window.history.replaceState(null, "", `/pages/reset-password${expired ? "?reason=expired" : ""}`);
    } else {
      t = sessionStorage.getItem(STORAGE_KEY);
    }
    let cancelled = false;
    const check = t ? authApi.verifyResetToken(t) : Promise.reject(new Error("no token"));
    check
      .then(() => {
        if (cancelled) return;
        setToken(t);
        setStatus("form");
      })
      .catch(() => {
        if (cancelled) return;
        sessionStorage.removeItem(STORAGE_KEY);
        setStatus("invalid");
      });
    return () => {
      cancelled = true;
    };
  }, [urlToken, expired]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setGlobalError(null);
    const errs: Record<string, string> = {};
    if (!checkPassword(password).valid) errs.password = "Le mot de passe ne respecte pas toutes les règles.";
    if (confirm !== password) errs.confirmPassword = "Les mots de passe ne correspondent pas.";
    setErrors(errs);
    if (Object.keys(errs).length || !token) return;

    setLoading(true);
    try {
      await authApi.resetPassword({ token, password, confirmPassword: confirm });
      sessionStorage.removeItem(STORAGE_KEY);
      setStatus("success");
    } catch (err) {
      if (!(err instanceof ApiError)) {
        setGlobalError("Une erreur est survenue.");
      } else if (err.code === "INVALID_RESET_TOKEN") {
        sessionStorage.removeItem(STORAGE_KEY);
        setStatus("invalid");
      } else if (err.code === "WEAK_PASSWORD") {
        const failed = (err.data.failedRules as string[]) ?? [];
        const labels = PASSWORD_RULES.filter((r) => failed.includes(r.id)).map((r) => r.label.toLowerCase());
        setErrors({ password: `Règle non respectée : ${labels.join(", ")}.` });
      } else if (err.code === "PASSWORD_REUSED") {
        setErrors({ password: err.message });
      } else if (Object.keys(err.fields).length) {
        setErrors(err.fields);
      } else {
        setGlobalError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }

  if (status === "checking") {
    return (
      <AuthShell>
        <div className="flex justify-center py-10">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2A2A36] border-t-[#FF3B6B]" />
        </div>
      </AuthShell>
    );
  }

  if (status === "invalid") {
    return (
      <AuthShell backHref="/pages/login">
        <div className="text-center">
          <h1 className="text-3xl font-bold">Lien invalide ou expiré</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#A1A1AA]">
            Pour ta sécurité, un lien de réinitialisation n&apos;est valable que 30 minutes et ne peut servir qu&apos;une
            seule fois. Fais une nouvelle demande.
          </p>
        </div>
        <Link href="/pages/forgot-password">
          <Button>Demander un nouveau lien</Button>
        </Link>
        <Link href="/pages/login" className="text-center text-sm font-medium text-[#FF3B6B] hover:underline">
          Retour à la connexion
        </Link>
      </AuthShell>
    );
  }

  if (status === "success") {
    const items = [
      { icon: <ShieldCheckIcon />, title: "Votre compte est sécurisé", text: "Votre mot de passe a été modifié avec succès et vos autres sessions ont été déconnectées." },
      { icon: <LockIcon size={28} />, title: "Pensez à le garder confidentiel", text: "Ne partagez jamais votre mot de passe avec qui que ce soit." },
      { icon: <DevicesIcon />, title: "Connectez-vous sur vos appareils", text: "Utilisez votre nouveau mot de passe pour vous connecter partout." },
    ];
    return (
      <AuthShell showLogo={false}>
        <div className="pt-8 text-center">
          <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#FF3B6B] to-[#8B2CFF]">
            <CheckIcon size={44} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold">Mot de passe réinitialisé !</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#A1A1AA]">
            Votre mot de passe a bien été mis à jour. Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.
          </p>
        </div>
        <div className="divide-y divide-[#2A2A36] rounded-2xl border border-[#2A2A36] bg-[#14141C] px-5">
          {items.map((it) => (
            <div key={it.title} className="flex gap-4 py-4">
              <span className="text-[#FF3B6B]">{it.icon}</span>
              <div>
                <p className="font-semibold">{it.title}</p>
                <p className="mt-1 text-sm text-[#A1A1AA]">{it.text}</p>
              </div>
            </div>
          ))}
        </div>
        <Button onClick={() => router.replace("/pages/login")}>Se connecter</Button>
        <Link href="/" className="text-center text-sm font-medium text-[#FF3B6B] hover:underline">
          Retour à l&apos;accueil
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell backHref="/pages/login">
      <div className="text-center">
        <h1 className="text-3xl font-bold">Nouveau mot de passe</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#A1A1AA]">
          Choisissez un nouveau mot de passe sécurisé pour votre compte.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
        {expired && (
          <FormAlert tone="info">
            Ton mot de passe a expiré (il doit être changé tous les 90 jours). Choisis-en un nouveau pour continuer.
          </FormAlert>
        )}
        {globalError && <FormAlert>{globalError}</FormAlert>}
        <div className="flex flex-col gap-3">
          <Input label="Nouveau mot de passe" icon={<LockIcon />} type="password" placeholder="············"
            autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
            error={errors.password} maxLength={128} />
          <PasswordStrength password={password} />
        </div>
        <Input label="Confirmer le mot de passe" icon={<LockIcon />} type="password" placeholder="············"
          autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
          error={errors.confirmPassword} maxLength={128} />
        <Button type="submit" loading={loading}>Réinitialiser le mot de passe</Button>
      </form>

      <Link href="/pages/login" className="text-center text-sm font-medium text-[#FF3B6B] hover:underline">
        Retour à la connexion
      </Link>
    </AuthShell>
  );
}
