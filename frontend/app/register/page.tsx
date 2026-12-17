"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AuthShell, { FormAlert } from "@/components/AuthShell";
import { RedirectIfAuthenticated, useAuth } from "@/components/AuthProvider";
import Button from "@/components/Button";
import { AtIcon, CheckIcon, LockIcon, MailIcon, UserIcon } from "@/components/Icons";
import Input from "@/components/Input";
import PasswordStrength from "@/components/PasswordStrength";
import { ApiError, authApi } from "@/lib/api";
import { checkPassword } from "@/lib/passwordPolicy";
import { normalizeUsername, usernameError } from "@/lib/username";

export default function RegisterPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [form, setForm] = useState({ name: "", username: "", email: "", password: "", confirmPassword: "" });
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const update = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const passwordContext = { email: form.email, name: form.name, username: normalizeUsername(form.username) };
  const policy = checkPassword(form.password, passwordContext);

  function validate() {
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Indique ton nom (2 caractères minimum).";
    const uErr = usernameError(form.username);
    if (uErr) errs.username = uErr;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = "Adresse e-mail invalide.";
    if (!policy.valid) errs.password = "Le mot de passe ne respecte pas toutes les règles.";
    if (form.confirmPassword !== form.password) errs.confirmPassword = "Les mots de passe ne correspondent pas.";
    if (!accepted) errs.acceptTerms = "Tu dois accepter les conditions pour continuer.";
    return errs;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setGlobalError(null);
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      const { user } = await authApi.register({ ...form, username: normalizeUsername(form.username), acceptTerms: accepted });
      setUser(user);
      router.replace("/home");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "EMAIL_TAKEN") setErrors({ email: err.message });
        else if (err.code === "USERNAME_TAKEN") setErrors({ username: err.message });
        else if (Object.keys(err.fields).length) setErrors(err.fields);
        else setGlobalError(err.message);
      } else {
        setGlobalError("Une erreur est survenue.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <RedirectIfAuthenticated>
    <AuthShell backHref="/">
      <div className="text-center">
        <h1 className="text-3xl font-bold">Créer un compte</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
          Rejoignez ShareFlix et profitez de soirées
          <br />
          cinéma inoubliables avec vos amis.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        {globalError && <FormAlert>{globalError}</FormAlert>}

        <Input label="Nom complet" icon={<UserIcon />} placeholder="Ex : Emma Dupont" autoComplete="name"
          value={form.name} onChange={update("name")} error={errors.name} maxLength={60} />

        <Input label="Pseudo" icon={<AtIcon />} placeholder="emma_cine" autoComplete="username"
          autoCapitalize="none" spellCheck={false} value={form.username} onChange={update("username")}
          error={errors.username} maxLength={21}
          hint="3 à 20 caractères : lettres, chiffres et « _ ». Visible par les membres de tes groupes." />

        <Input label="Adresse e-mail" icon={<MailIcon />} type="email" placeholder="exemple@email.com"
          autoComplete="email" value={form.email} onChange={update("email")} error={errors.email} maxLength={254} />

        <div className="flex flex-col gap-3">
          <Input label="Mot de passe" icon={<LockIcon />} type="password" placeholder="············"
            autoComplete="new-password" value={form.password} onChange={update("password")}
            error={errors.password} maxLength={128} />
          <PasswordStrength password={form.password} context={passwordContext} />
        </div>

        <Input label="Confirmer le mot de passe" icon={<LockIcon />} type="password" placeholder="············"
          autoComplete="new-password" value={form.confirmPassword} onChange={update("confirmPassword")}
          error={errors.confirmPassword} maxLength={128} />

        <div className="flex flex-col gap-1.5">
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={accepted} onChange={() => setAccepted((v) => !v)} className="peer sr-only" />
            <span
              className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#8B2CFF] ${
                accepted ? "border-transparent bg-gradient-to-br from-[#FF3B6B] to-[#8B2CFF]" : "border-[#2A2A36] bg-[#1E1E28]"
              }`}
            >
              {accepted && <CheckIcon size={12} className="text-white" />}
            </span>
            <span className="text-sm leading-relaxed text-white">
              J&apos;accepte les <Link href="/confidentialite" target="_blank" className="font-medium text-[#FF3B6B] hover:underline">Conditions d&apos;utilisation</Link> et la{" "}
              <Link href="/confidentialite" target="_blank" className="font-medium text-[#FF3B6B] hover:underline">Politique de confidentialité</Link>
            </span>
          </label>
          {errors.acceptTerms && <p role="alert" className="px-1 text-xs text-[#FF3B6B]">{errors.acceptTerms}</p>}
        </div>

        <Button type="submit" loading={loading}>Créer mon compte</Button>
      </form>

      <p className="text-center text-sm text-[#A1A1AA]">
        Déjà un compte ?{" "}
        <Link href="/login" className="font-semibold text-[#FF3B6B] hover:underline">
          Se connecter
        </Link>
      </p>
    </AuthShell>
    </RedirectIfAuthenticated>
  );
}
