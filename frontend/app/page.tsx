import Image from "next/image";
import Link from "next/link";
import { RedirectIfAuthenticated } from "@/components/AuthProvider";
import Button from "@/components/Button";

export default function HomePage() {
  return (
    <RedirectIfAuthenticated>
    <main className="min-h-screen bg-[#08080D] text-white flex flex-col items-center justify-center px-8">
      {/* Logo + stars section */}
      <div className="relative flex items-center justify-center mb-8">
        {/* Decorative stars */}
        <span className="absolute top-0 left-0 text-[#8B2CFF] text-xl select-none">★</span>
        <span className="absolute top-2 right-2 text-[#8B2CFF] text-sm select-none">★</span>
        <span className="absolute bottom-0 left-4 text-[#8B2CFF] text-xs select-none">★</span>
        <span className="absolute bottom-1 right-0 text-[#8B2CFF] text-base select-none">★</span>

        {/* Logo */}
        <Image
          src="/Logo.svg"
          alt="ShareFlix logo"
          width={120}
          height={120}
          priority
          className="relative z-10"
        />
      </div>

      {/* Heading */}
      <h1 className="text-2xl font-bold text-white text-center mb-3">
        Bienvenue sur ShareFlix
      </h1>

      {/* Subtitle */}
      <p className="text-[#A1A1AA] text-center text-base mb-12 leading-relaxed">
        L&apos;app pour choisir quoi regarder,<br />ensemble.
      </p>

      {/* Buttons */}
      <div className="w-full max-w-xs flex flex-col gap-4">
        <Link href="/register">
          <Button>Créer un compte</Button>
        </Link>

        <Link href="/login">
          <button
            type="button"
            className="h-13 w-full rounded-2xl bg-[#1E1E28] px-4 py-3 font-semibold text-white border border-[#2E2E3A] hover:bg-[#2E2E3A] transition-colors"
          >
            Se connecter
          </button>
        </Link>
      </div>

      <Link href="/confidentialite" className="mt-10 text-xs text-[#71717A] hover:text-white hover:underline">
        Confidentialité et conditions
      </Link>
    </main>
    </RedirectIfAuthenticated>
  );
}
