"use client";

import { useEffect, useRef } from "react";
import { XIcon } from "@/components/Icons";

/** Panneau modal qui monte du bas de l'écran (dialog natif : focus et Échap gérés par le navigateur). */
export default function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 mt-auto max-h-[85vh] w-full max-w-none bg-transparent p-0 backdrop:bg-black/70 sm:m-auto sm:max-w-md"
    >
      <div className="mx-auto flex max-h-[85vh] max-w-md flex-col rounded-t-3xl border border-[#2A2A36] bg-[#14141C] text-white sm:rounded-3xl">
        <div className="flex items-center justify-between px-5 pb-3 pt-5">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-full p-1.5 text-[#A1A1AA] hover:bg-white/10 hover:text-white">
            <XIcon size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-6">{open && children}</div>
      </div>
    </dialog>
  );
}
