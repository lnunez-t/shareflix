import type { PublicUser } from "@/lib/api";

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

export default function Avatar({ user, size = 36, ring = false }: { user: PublicUser; size?: number; ring?: boolean }) {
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

export function AvatarStack({ users, max = 3, size = 24, extra = 0 }: { users: PublicUser[]; max?: number; size?: number; extra?: number }) {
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
