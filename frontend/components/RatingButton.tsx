"use client";

import { ChevronDownIcon, ChevronUpIcon } from "@/components/Icons";

/** Vote d'une proposition : ▲ pour, ▼ contre ; recliquer annule. */
export default function RatingButton({
  score,
  myVote,
  onVote,
  disabled = false,
}: {
  score: number;
  myVote: -1 | 0 | 1;
  onVote: (value: -1 | 0 | 1) => void;
  disabled?: boolean;
}) {
  const up = myVote === 1;
  const down = myVote === -1;
  return (
    <div
      className={`flex flex-shrink-0 items-center gap-1 rounded-xl px-1.5 py-1 ${
        up ? "bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF]" : "bg-[#1E1E28]"
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onVote(up ? 0 : 1)}
        aria-pressed={up}
        aria-label="Voter pour"
        className="rounded-lg p-1 text-white hover:bg-white/10 disabled:opacity-50"
      >
        <ChevronUpIcon />
      </button>
      <span className="min-w-5 text-center text-sm font-bold text-white" aria-label={`Score ${score}`}>
        {score}
      </span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onVote(down ? 0 : -1)}
        aria-pressed={down}
        aria-label="Voter contre"
        className={`rounded-lg p-1 hover:bg-white/10 disabled:opacity-50 ${down ? "text-[#FF3B6B]" : "text-white"}`}
      >
        <ChevronDownIcon />
      </button>
    </div>
  );
}
