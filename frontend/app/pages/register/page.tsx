"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import Button from "@/components/Button";

export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [accepted, setAccepted] = useState(false);

  return (
    <main className="min-h-screen bg-[#08080D] px-6 py-10 text-white">
      <section className="mx-auto flex max-w-md flex-col gap-8">

        {/* Logo */}
        <div className="flex flex-col items-center gap-3">
          <div className="relative flex items-center justify-center w-24 h-24">
            <Image
              src="/logo.png"
              alt="ShareFlix logo"
              width={72}
              height={72}
              priority
              className="relative z-10"
            />
          </div>
        </div>

        {/* Titre */}
        <div className="text-center">
          <h1 className="text-3xl font-bold">Créer un compte</h1>
          <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">
            Rejoignez ShareFlix et profitez de soirées<br />
            cinéma inoubliables avec vos amis.
          </p>
        </div>

        {/* Formulaire */}
        <form className="flex flex-col gap-5">

          {/* Nom complet */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-white">Nom complet</label>
            <div className="flex items-center gap-3 h-13 rounded-2xl border border-[#2A2A36] bg-[#1E1E28] px-4">
              {/* Icône user */}
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A1A1AA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
              </svg>
              <input
                className="flex-1 bg-transparent text-white placeholder:text-[#A1A1AA] outline-none text-sm"
                placeholder="Ex : Emma Dupont"
                type="text"
                autoComplete="name"
              />
            </div>
          </div>

          {/* Adresse e-mail */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-white">Adresse e-mail</label>
            <div className="flex items-center gap-3 h-13 rounded-2xl border border-[#2A2A36] bg-[#1E1E28] px-4">
              {/* Icône mail */}
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A1A1AA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
              </svg>
              <input
                className="flex-1 bg-transparent text-white placeholder:text-[#A1A1AA] outline-none text-sm"
                placeholder="exemple@email.com"
                type="email"
                autoComplete="email"
              />
            </div>
          </div>

          {/* Mot de passe */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-white">Mot de passe</label>
            <div className="flex items-center gap-3 h-13 rounded-2xl border border-[#2A2A36] bg-[#1E1E28] px-4">
              {/* Icône cadenas */}
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A1A1AA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <input
                className="flex-1 bg-transparent text-white placeholder:text-[#A1A1AA] outline-none text-sm"
                placeholder="············"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-[#A1A1AA] hover:text-white transition-colors"
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              >
                {showPassword ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
            <p className="text-xs text-[#A1A1AA] px-1">
              8 caractères minimum avec une majuscule, un chiffre et un caractère spécial.
            </p>
          </div>

          {/* Confirmer le mot de passe */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-white">Confirmer le mot de passe</label>
            <div className="flex items-center gap-3 h-13 rounded-2xl border border-[#2A2A36] bg-[#1E1E28] px-4">
              {/* Icône cadenas */}
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A1A1AA" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <input
                className="flex-1 bg-transparent text-white placeholder:text-[#A1A1AA] outline-none text-sm"
                placeholder="············"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="text-[#A1A1AA] hover:text-white transition-colors"
                aria-label={showConfirm ? "Masquer la confirmation" : "Afficher la confirmation"}
              >
                {showConfirm ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* CGU */}
          <label className="flex items-start gap-3 cursor-pointer">
            <div className="relative mt-0.5 flex-shrink-0">
              <input
                type="checkbox"
                checked={accepted}
                onChange={() => setAccepted((v) => !v)}
                className="sr-only"
              />
              <div
                className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                  accepted
                    ? "bg-gradient-to-br from-[#FF3B6B] to-[#8B2CFF] border-transparent"
                    : "border-[#2A2A36] bg-[#1E1E28]"
                }`}
              >
                {accepted && (
                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </div>
            </div>
            <span className="text-sm text-white leading-relaxed">
              J&apos;accepte les{" "}
              <span className="text-[#FF3B6B] font-medium cursor-pointer hover:underline">Conditions d&apos;utilisation</span>
              {" "}et la{" "}
              <span className="text-[#FF3B6B] font-medium cursor-pointer hover:underline">Politique de confidentialité</span>
            </span>
          </label>

          {/* Bouton */}
          <Button type="submit">Se connecter</Button>
        </form>

        {/* Lien connexion */}
        <p className="text-center text-sm text-[#A1A1AA]">
          Déjà un compte ?{" "}
          <Link href="/pages/login" className="font-semibold text-[#FF3B6B] hover:underline">
            Se connecter
          </Link>
        </p>

      </section>
    </main>
  );
}