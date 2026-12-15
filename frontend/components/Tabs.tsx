"use client";

export default function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="flex border-b border-[#1E1E28]">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={`relative flex-1 pb-3 text-sm font-medium transition-colors ${active ? "text-white" : "text-[#A1A1AA] hover:text-white"}`}
          >
            {t.label}
            {active && <span className="absolute inset-x-4 -bottom-px h-0.5 rounded-full bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF]" />}
          </button>
        );
      })}
    </div>
  );
}

/** Pastilles de filtre (Tout / Films / Séries…). */
export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`flex-shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            o.value === value ? "bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF] text-white" : "bg-[#1E1E28] text-[#A1A1AA] hover:text-white"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
