"use client";

import { CheckIcon, XIcon } from "@/components/Icons";
import { checkPassword, passwordStrength, type PasswordContext } from "@/lib/passwordPolicy";

const LEVELS = [
  { label: "", color: "text-[#A1A1AA]" },
  { label: "Faible", color: "text-[#FF3B6B]" },
  { label: "Moyen", color: "text-[#F5A524]" },
  { label: "Fort", color: "text-[#4ADE80]" },
  { label: "Très fort", color: "text-[#4ADE80]" },
];

export default function PasswordStrength({ password, context }: { password: string; context?: PasswordContext }) {
  const score = passwordStrength(password, context);
  const { results } = checkPassword(password, context);
  const level = LEVELS[score];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-2" aria-hidden>
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition-colors ${
                i <= score ? "bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF]" : "bg-[#2A2A36]"
              }`}
            />
          ))}
        </div>
        <span className={`w-16 text-right text-xs font-medium ${level.color}`} aria-live="polite">
          {level.label}
        </span>
      </div>
      {password && (
        <ul className="grid gap-1 text-xs">
          {results.map((r) => (
            <li key={r.id} className={`flex items-center gap-2 ${r.ok ? "text-[#4ADE80]" : "text-[#A1A1AA]"}`}>
              {r.ok ? <CheckIcon /> : <XIcon />}
              {r.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
