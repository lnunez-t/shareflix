"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { FormAlert } from "@/components/AuthShell";
import Button from "@/components/Button";
import { LockIcon, LogoutIcon, TrashIcon, UserIcon } from "@/components/Icons";
import Input from "@/components/Input";
import MobileHeader from "@/components/MobileHeader";
import Sheet from "@/components/Sheet";
import PasswordStrength from "@/components/PasswordStrength";
import { ErrorState, SectionHeader, Spinner } from "@/components/States";
import { ApiError, api, type Profile } from "@/lib/api";
import { checkPassword, PASSWORD_RULES } from "@/lib/passwordPolicy";
import { clearSessionHint } from "@/lib/session";
import { useApi } from "@/lib/useApi";

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsContent />
    </AppShell>
  );
}

function SettingsContent() {
  const { data, error, loading, reload } = useApi<{ profile: Profile }>("/me/profile");
  const { logout } = useAuth();
  const router = useRouter();

  if (loading) return <Spinner />;
  if (error || !data) return error ? <ErrorState error={error} onRetry={reload} /> : null;

  return (
    <>
      <MobileHeader back="/profile" title="Paramètres" />
      <ProfileForm profile={data.profile} />
      <PasswordForm profile={data.profile} />
      <MyData />
      <button
        type="button"
        onClick={async () => {
          await logout();
          router.replace("/login");
        }}
        className="flex items-center justify-center gap-2 rounded-2xl border border-[#2A2A36] py-3.5 text-sm font-semibold text-[#FF3B6B] hover:bg-white/5"
      >
        <LogoutIcon /> Se déconnecter
      </button>
    </>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { setUser, user } = useAuth();
  const [name, setName] = useState(profile.name);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        setStatus(null);
        try {
          const { profile: p } = await api.me.updateProfile({ name: name.trim(), bio: bio.trim() });
          if (user) setUser({ ...user, name: p.name });
          setStatus({ ok: true, message: "Profil mis à jour." });
        } catch (err) {
          setStatus({ ok: false, message: err instanceof ApiError ? Object.values(err.fields)[0] ?? err.message : "Une erreur est survenue." });
        } finally {
          setLoading(false);
        }
      }}
    >
      <SectionHeader title="Mon profil" />
      {status && <FormAlert tone={status.ok ? "info" : "error"}>{status.message}</FormAlert>}
      <Input label="Nom" icon={<UserIcon />} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="bio" className="text-sm font-medium">Bio</label>
        <textarea
          id="bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={160}
          rows={3}
          placeholder="Passionné·e de cinéma et de séries depuis toujours…"
          className="rounded-2xl border border-[#2A2A36] bg-[#1E1E28] p-4 text-sm text-white outline-none placeholder:text-[#A1A1AA] focus:border-[#8B2CFF]"
        />
        <p className="px-1 text-right text-xs text-[#A1A1AA]">{bio.length}/160</p>
      </div>
      <Button type="submit" loading={loading} disabled={name.trim().length < 2}>Enregistrer</Button>
    </form>
  );
}

function PasswordForm({ profile }: { profile: Profile }) {
  const { setUser } = useAuth();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const ctx = { email: profile.email, name: profile.name, username: profile.username };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    const errs: Record<string, string> = {};
    if (!current) errs.currentPassword = "Indique ton mot de passe actuel.";
    if (!checkPassword(password, ctx).valid) errs.password = "Le mot de passe ne respecte pas toutes les règles.";
    if (confirm !== password) errs.confirmPassword = "Les mots de passe ne correspondent pas.";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      const { user } = await api.me.changePassword({ currentPassword: current, password, confirmPassword: confirm });
      setUser(user);
      setCurrent("");
      setPassword("");
      setConfirm("");
      setStatus({ ok: true, message: "Mot de passe modifié. Tes autres appareils ont été déconnectés." });
    } catch (err) {
      if (!(err instanceof ApiError)) setStatus({ ok: false, message: "Une erreur est survenue." });
      else if (err.code === "WRONG_PASSWORD") setErrors({ currentPassword: err.message });
      else if (err.code === "PASSWORD_REUSED") setErrors({ password: err.message });
      else if (err.code === "WEAK_PASSWORD") {
        const failed = (err.data.failedRules as string[]) ?? [];
        setErrors({ password: `Règle non respectée : ${PASSWORD_RULES.filter((r) => failed.includes(r.id)).map((r) => r.label.toLowerCase()).join(", ")}.` });
      } else setStatus({ ok: false, message: err.message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 border-t border-[#1E1E28] pt-6" noValidate>
      <SectionHeader title="Mot de passe" />
      <p className="-mt-2 text-xs text-[#A1A1AA]">
        Expire le {new Date(profile.passwordExpiresAt).toLocaleDateString("fr-FR", { dateStyle: "long" })} (renouvellement tous les 90 jours).
      </p>
      {status && <FormAlert tone={status.ok ? "info" : "error"}>{status.message}</FormAlert>}
      <Input label="Mot de passe actuel" icon={<LockIcon />} type="password" autoComplete="current-password"
        value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.currentPassword} maxLength={128} />
      <div className="flex flex-col gap-3">
        <Input label="Nouveau mot de passe" icon={<LockIcon />} type="password" autoComplete="new-password"
          value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} maxLength={128} />
        <PasswordStrength password={password} context={ctx} />
      </div>
      <Input label="Confirmer le nouveau mot de passe" icon={<LockIcon />} type="password" autoComplete="new-password"
        value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirmPassword} maxLength={128} />
      <Button type="submit" loading={loading}>Changer le mot de passe</Button>
    </form>
  );
}

function MyData() {
  const [exporting, setExporting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function download() {
    setExporting(true);
    setError(null);
    try {
      const data = await api.me.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `shareflix-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Export impossible.");
    } finally {
      setExporting(false);
    }
  }

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    setDeleting(true);
    setError(null);
    try {
      await api.me.deleteAccount(password);
      clearSessionHint();
      // Navigation complète : repart d'un état vierge (sinon RequireAuth enverrait vers /login).
      window.location.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.fields.password ?? err.message : "Suppression impossible.");
      setDeleting(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 border-t border-[#1E1E28] pt-6">
      <SectionHeader title="Mes données" />
      <p className="-mt-1 text-xs text-[#A1A1AA]">
        Télécharge une copie de toutes tes données (profil, groupes, listes, likes, avis…) au format JSON.{" "}
        <Link href="/confidentialite" className="text-[#FF3B6B] hover:underline">Confidentialité et conditions</Link>
      </p>
      {error && !confirmOpen && <FormAlert>{error}</FormAlert>}
      <Button variant="secondary" onClick={download} loading={exporting}>Télécharger mes données</Button>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setPassword("");
          setConfirmOpen(true);
        }}
        className="flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold text-[#FF3B6B] hover:bg-[#FF3B6B]/10"
      >
        <TrashIcon size={16} /> Supprimer mon compte
      </button>

      <Sheet open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Supprimer mon compte">
        <form onSubmit={remove} className="flex flex-col gap-4" noValidate>
          <p className="text-sm leading-relaxed text-[#C4C4CC]">
            Ton compte, tes listes, tes likes, tes avis et ta photo seront <strong>définitivement</strong> supprimés.
            Dans tes groupes, la gestion passe au membre suivant ; un groupe dont tu es le seul membre disparaît.
          </p>
          {error && <FormAlert>{error}</FormAlert>}
          <Input label="Confirme avec ton mot de passe" icon={<LockIcon />} type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} maxLength={128} />
          <Button type="submit" loading={deleting} disabled={!password}>Supprimer définitivement</Button>
        </form>
      </Sheet>
    </section>
  );
}
