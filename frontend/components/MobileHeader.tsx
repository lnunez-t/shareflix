"use client";

import { useRouter } from "next/navigation";
import { ArrowLeftIcon } from "@/components/Icons";

/** En-tête de page : titre, retour optionnel, actions à droite. */
export default function MobileHeader({
  title,
  subtitle,
  back = false,
  right,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  back?: boolean | string;
  right?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <header className="flex items-start gap-3">
      {back && (
        <button
          type="button"
          aria-label="Retour"
          onClick={() => (typeof back === "string" ? router.push(back) : router.back())}
          className="-ml-1 mt-1 rounded-full p-1 text-white hover:bg-white/10"
        >
          <ArrowLeftIcon />
        </button>
      )}
      <div className="min-w-0 flex-1">
        {title && <h1 className="truncate text-2xl font-bold text-white">{title}</h1>}
        {subtitle && <p className="mt-0.5 text-sm text-[#A1A1AA]">{subtitle}</p>}
      </div>
      {right && <div className="flex flex-shrink-0 items-center gap-2">{right}</div>}
    </header>
  );
}
