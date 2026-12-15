"use client";

import { useState } from "react";
import { imageSrc, type GroupSummary, type PublicUser } from "@/lib/api";

type AvatarUser = Pick<PublicUser, "id" | "name"> & { avatarUrl?: string | null };

const GRADIENTS = [
  "from-[#FF3B6B] to-[#8B2CFF]",
  "from-[#F5A524] to-[#FF3B6B]",
  "from-[#22D3EE] to-[#8B2CFF]",
  "from-[#4ADE80] to-[#22D3EE]",
  "from-[#8B2CFF] to-[#3B82F6]",
  "from-[#FB7185] to-[#F5A524]",
];

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** Photo servie par l'API ; si elle ne charge pas (session expirée, photo supprimée), on retombe sur le repli. */
function Photo({ src, alt, size, className, fallback }: { src: string; alt: string; size: number; className: string; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- image authentifiée servie par l'API, pas d'optimisation Next
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      onError={() => setFailed(src)}
      className={`flex-shrink-0 object-cover ${className}`}
    />
  );
}

export default function Avatar({ user, size = 36, ring = false }: { user: AvatarUser; size?: number; ring?: boolean }) {
  const initialsAvatar = <InitialsAvatar user={user} size={size} ring={ring} />;
  const src = imageSrc(user.avatarUrl);
  if (!src) return initialsAvatar;
  return (
    <Photo src={src} alt={user.name} size={size} fallback={initialsAvatar}
      className={`rounded-full bg-[#1E1E28] ${ring ? "ring-2 ring-[#14141C]" : ""}`} />
  );
}

function InitialsAvatar({ user, size, ring }: { user: AvatarUser; size: number; ring: boolean }) {
  return (
    <span
      title={user.name}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={`inline-flex flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-semibold text-white ${
        GRADIENTS[hash(user.id) % GRADIENTS.length]
      } ${ring ? "ring-2 ring-[#14141C]" : ""}`}
    >
      {initials(user.name)}
    </span>
  );
}

export function AvatarStack({ users, max = 3, size = 24, extra = 0 }: { users: AvatarUser[]; max?: number; size?: number; extra?: number }) {
  const shown = users.slice(0, max);
  const more = users.length - shown.length + extra;
  return (
    <div className="flex items-center -space-x-2">
      {shown.map((u) => (
        <Avatar key={u.id} user={u} size={size} ring />
      ))}
      {more > 0 && (
        <span
          style={{ width: size, height: size, fontSize: size * 0.4 }}
          className="inline-flex items-center justify-center rounded-full bg-[#2A2A36] font-semibold text-white ring-2 ring-[#14141C]"
        >
          +{more}
        </span>
      )}
    </div>
  );
}

/** Photo du groupe, ou à défaut les avatars de ses premiers membres. */
export function GroupAvatar({
  group,
  size = 32,
  max = 3,
  extra = 0,
}: {
  group: Pick<GroupSummary, "name" | "photoUrl"> & { members: AvatarUser[] };
  size?: number;
  max?: number;
  extra?: number;
}) {
  const stack = <AvatarStack users={group.members} max={max} size={size} extra={extra} />;
  const src = imageSrc(group.photoUrl);
  if (!src) return stack;
  const photoSize = Math.round(size * 1.6);
  return <Photo src={src} alt={group.name} size={photoSize} fallback={stack} className="rounded-2xl bg-[#1E1E28]" />;
}
