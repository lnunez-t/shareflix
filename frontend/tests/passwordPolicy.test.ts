import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkPassword } from "@/lib/passwordPolicy";

/** Code sans le commentaire d'en-tête (qui diffère volontairement entre les deux copies). */
function body(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8").replace(/^\/\*\*[\s\S]*?\*\/\s*/, "");
}

describe("politique de mot de passe", () => {
  it("la copie frontend est identique à celle du backend (qui fait foi)", () => {
    expect(body("../lib/passwordPolicy.ts")).toBe(body("../../backend/src/lib/passwordPolicy.ts"));
  });

  it("refuse un mot de passe qui contient le pseudo", () => {
    const ctx = { email: "emma@example.com", name: "Emma Dupont", username: "cinephile" };
    const { results } = checkPassword("Super-Cinephile-2026!", ctx);
    expect(results.find((r) => r.id === "notPersonal")?.ok).toBe(false);
    expect(checkPassword("Super-Popcorn-2026!x", ctx).valid).toBe(true);
  });
});
