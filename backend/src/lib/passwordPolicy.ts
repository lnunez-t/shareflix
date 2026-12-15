/**
 * Politique de mot de passe ShareFlix.
 * ⚠️ Copie synchronisée dans frontend/lib/passwordPolicy.ts : modifier les deux.
 * Le backend fait foi ; le frontend ne sert qu'au retour visuel en direct.
 */

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

// Liste courte des mots de passe / racines les plus courants (comparaison insensible à la casse,
// après suppression des chiffres et caractères spéciaux en fin de chaîne).
const COMMON_PASSWORDS = new Set([
  "password", "motdepasse", "azerty", "azertyuiop", "qwerty", "qwertyuiop", "123456",
  "12345678", "123456789", "1234567890", "admin", "administrator", "welcome", "bienvenue",
  "letmein", "iloveyou", "jetaime", "soleil", "football", "monkey", "dragon", "master",
  "sunshine", "princess", "shadow", "baseball", "superman", "batman", "trustno1",
  "shareflix", "netflix", "passw0rd", "p@ssword", "p@ssw0rd", "changeme", "secret",
  "loulou", "doudou", "chouchou", "marseille", "paris", "france",
]);

export type PasswordContext = {
  email?: string;
  name?: string;
  username?: string;
};

export type PasswordRule = {
  id: string;
  label: string;
  test: (password: string, ctx: PasswordContext) => boolean;
};

function personalTokens(ctx: PasswordContext): string[] {
  const tokens: string[] = [];
  if (ctx.email) {
    const local = ctx.email.split("@")[0] ?? "";
    tokens.push(...local.split(/[^a-zA-Z0-9]+/));
  }
  if (ctx.name) {
    tokens.push(...ctx.name.split(/\s+/));
  }
  if (ctx.username) {
    tokens.push(...ctx.username.split(/[^a-zA-Z0-9]+/));
  }
  return tokens.map((t) => t.toLowerCase()).filter((t) => t.length >= 3);
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: "length",
    label: `Entre ${PASSWORD_MIN_LENGTH} et ${PASSWORD_MAX_LENGTH} caractères`,
    test: (p) => p.length >= PASSWORD_MIN_LENGTH && p.length <= PASSWORD_MAX_LENGTH,
  },
  { id: "lower", label: "Une lettre minuscule", test: (p) => /\p{Ll}/u.test(p) },
  { id: "upper", label: "Une lettre majuscule", test: (p) => /\p{Lu}/u.test(p) },
  { id: "digit", label: "Un chiffre", test: (p) => /\d/.test(p) },
  {
    id: "special",
    label: "Un caractère spécial (!@#$%…)",
    test: (p) => /[^\p{L}\p{N}\s]/u.test(p),
  },
  {
    id: "noEdgeSpaces",
    label: "Pas d'espace au début ni à la fin",
    test: (p) => p.length > 0 && p === p.trim(),
  },
  {
    id: "noRepeat",
    label: "Pas 3 caractères identiques à la suite",
    test: (p) => p.length > 0 && !/(.)\1\1/u.test(p),
  },
  {
    id: "notCommon",
    label: "Pas un mot de passe courant",
    test: (p) => {
      const lower = p.toLowerCase();
      // "Password2024!" → "password"
      const root = lower.replace(/[^\p{L}]+$/u, "");
      return p.length > 0 && !COMMON_PASSWORDS.has(lower) && !COMMON_PASSWORDS.has(root);
    },
  },
  {
    id: "notPersonal",
    label: "Ne contient ni ton nom, ni ton pseudo, ni ton e-mail",
    test: (p, ctx) => {
      const lower = p.toLowerCase();
      return p.length > 0 && !personalTokens(ctx).some((t) => lower.includes(t));
    },
  },
];

export function checkPassword(password: string, ctx: PasswordContext = {}) {
  const results = PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    ok: rule.test(password, ctx),
  }));
  return { valid: results.every((r) => r.ok), results };
}

/** Score 0–4 pour la jauge de force. */
export function passwordStrength(password: string, ctx: PasswordContext = {}): number {
  if (!password) return 0;
  const { valid, results } = checkPassword(password, ctx);
  const passed = results.filter((r) => r.ok).length;
  if (!valid) return passed >= results.length - 2 ? 2 : 1;
  return password.length >= 16 ? 4 : 3;
}
