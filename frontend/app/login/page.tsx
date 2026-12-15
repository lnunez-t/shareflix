"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AuthShell, { FormAlert } from "@/components/AuthShell";
import { useAuth } from "@/components/AuthProvider";
import Button from "@/components/Button";
import { LockIcon, MailIcon } from "@/components/Icons";
import Input from "@/components/Input";
import { ApiError, authApi } from "@/lib/api";
import { safeNext } from "@/lib/session";

export default function LoginPage() {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
  }, [user, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { user } = await authApi.login({ email, password });
      setUser(user);
      router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
    } catch (err) {
      setPassword("");
      if (err instanceof ApiError && err.code === "PASSWORD_EXPIRED" && typeof err.data.resetToken === "string") {
        router.push(`/reset-password?token=${encodeURIComponent(err.data.resetToken)}&reason=expired`);
        return;
      }
      if (err instanceof ApiError && err.code === "ACCOUNT_LOCKED") {
        const minutes = Math.ceil(Number(err.data.retryAfter ?? 900) / 60);
        setError(`Trop de tentatives. Ton compte est verrouillé pendant ${minutes} min.`);
      } else {
        setError(err instanceof ApiError ? err.message : "Une erreur est survenue.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell backHref="/">
      <div className="text-center">
        <h1 className="text-3xl font-bold">Connexion</h1>
        <p className="mt-2 text-sm text-[#A1A1AA]">Retrouve tes films, tes séries et tes listes partagées.</p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        {error && <FormAlert>{error}</FormAlert>}
        <Input
          label="Adresse e-mail"
          icon={<MailIcon />}
          type="email"
          placeholder="exemple@email.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          label="Mot de passe"
          icon={<LockIcon />}
          type="password"
          placeholder="············"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Link href="/forgot-password" className="-mt-2 self-end text-sm font-medium text-[#FF3B6B] hover:underline">
          Mot de passe oublié ?
        </Link>
        <Button type="submit" loading={loading} disabled={!email || !password}>
          Se connecter
        </Button>
      </form>

      <p className="text-center text-sm text-[#A1A1AA]">
        Pas encore de compte ?{" "}
        <Link href="/register" className="font-semibold text-[#FF3B6B] hover:underline">
          Créer un compte
        </Link>
      </p>
    </AuthShell>
  );
}
