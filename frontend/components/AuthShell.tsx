import Image from "next/image";
import Link from "next/link";
import { ArrowLeftIcon } from "@/components/Icons";

type AuthShellProps = {
  children: React.ReactNode;
  backHref?: string;
  showLogo?: boolean;
};

/** Mise en page commune aux écrans d'authentification (flèche retour + logo). */
export default function AuthShell({ children, backHref, showLogo = true }: AuthShellProps) {
  return (
    <main className="min-h-screen bg-[#08080D] px-6 py-8 text-white">
      <section className="mx-auto flex max-w-md flex-col gap-8">
        {backHref && (
          <Link href={backHref} aria-label="Retour" className="w-fit text-white/90 hover:text-white">
            <ArrowLeftIcon />
          </Link>
        )}
        {showLogo && (
          <div className="flex justify-center">
            <Image src="/logo.png" alt="ShareFlix" width={120} height={120} priority />
          </div>
        )}
        {children}
      </section>
    </main>
  );
}

export function FormAlert({ children, tone = "error" }: { children: React.ReactNode; tone?: "error" | "info" }) {
  return (
    <div
      role="alert"
      className={`rounded-2xl border px-4 py-3 text-sm ${
        tone === "error"
          ? "border-[#FF3B6B]/40 bg-[#FF3B6B]/10 text-[#FF8FA8]"
          : "border-[#8B2CFF]/40 bg-[#8B2CFF]/10 text-[#D4B5FF]"
      }`}
    >
      {children}
    </div>
  );
}
