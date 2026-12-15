"use client";

import { SearchIcon, XIcon } from "@/components/Icons";

export default function SearchBar({
  value,
  onChange,
  placeholder = "Rechercher un film, une série…",
  autoFocus = false,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="flex h-12 items-center gap-3 rounded-2xl border border-[#2A2A36] bg-[#14141C] px-4 focus-within:border-[#8B2CFF]">
      <SearchIcon size={18} className="text-[#A1A1AA]" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        maxLength={100}
        aria-label="Rechercher"
        className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-[#A1A1AA] [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Effacer" className="text-[#A1A1AA] hover:text-white">
          <XIcon size={16} />
        </button>
      )}
    </div>
  );
}
