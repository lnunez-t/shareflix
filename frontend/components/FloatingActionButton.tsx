"use client";

import { PlusIcon } from "@/components/Icons";

export default function FloatingActionButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="fixed bottom-24 right-[max(1.25rem,calc(50%-14rem+1.25rem))] z-30 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#FF3B6B] to-[#8B2CFF] text-white shadow-lg shadow-[#8B2CFF]/30 transition-transform hover:scale-105"
    >
      <PlusIcon size={26} />
    </button>
  );
}
