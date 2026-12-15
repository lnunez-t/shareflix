/** Même règle que backend/src/lib/username.ts : 3–20 caractères, a-z, 0-9, « _ ». */
export function normalizeUsername(value: string) {
  return value.trim().replace(/^@/, "").toLowerCase();
}

export function usernameError(value: string): string | null {
  const u = normalizeUsername(value);
  if (u.length < 3) return "Pseudo trop court (3 caractères minimum).";
  if (u.length > 20) return "Pseudo trop long (20 caractères maximum).";
  if (!/^[a-z0-9_]+$/.test(u)) return "Lettres, chiffres et « _ » uniquement.";
  return null;
}
