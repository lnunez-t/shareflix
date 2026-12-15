"use client";

import { useId, useState } from "react";
import { EyeIcon, EyeOffIcon } from "@/components/Icons";

type InputProps = {
  label: string;
  icon?: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "className">;

export default function Input({ label, icon, error, hint, type = "text", ...props }: InputProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-white">
        {label}
      </label>
      <div
        className={`flex h-13 items-center gap-3 rounded-2xl border bg-[#1E1E28] px-4 transition-colors focus-within:border-[#8B2CFF] ${
          error ? "border-[#FF3B6B]" : "border-[#2A2A36]"
        }`}
      >
        {icon && <span className="text-[#A1A1AA]">{icon}</span>}
        <input
          id={id}
          type={isPassword && visible ? "text" : type}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-[#A1A1AA]"
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="text-[#A1A1AA] transition-colors hover:text-white"
            aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          >
            {visible ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="px-1 text-xs text-[#FF3B6B]">
          {error}
        </p>
      ) : (
        hint && <div className="px-1 text-xs text-[#A1A1AA]">{hint}</div>
      )}
    </div>
  );
}
