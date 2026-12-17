"use client";

import { HeartIcon } from "@/components/Icons";

/** Like d'une proposition : un appui pour aimer, un autre pour retirer son like. */
export default function LikeButton({
  likes,
  liked,
  onToggle,
  disabled = false,
}: {
  likes: number;
  liked: boolean;
  onToggle: (liked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onToggle(!liked)}
      aria-pressed={liked}
      aria-label={`${liked ? "Retirer mon like" : "J'aime"} (${likes} like${likes > 1 ? "s" : ""})`}
      className={`flex flex-shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition-colors disabled:opacity-50 ${
        liked ? "bg-gradient-to-r from-[#FF3B6B] to-[#8B2CFF] text-white" : "bg-[#1E1E28] text-white hover:bg-[#2A2A36]"
      }`}
    >
      <HeartIcon size={18} filled={liked} className={liked ? "text-white" : "text-[#FF3B6B]"} />
      <span className="min-w-3 text-center">{likes}</span>
    </button>
  );
}
