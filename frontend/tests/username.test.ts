import { describe, expect, it } from "vitest";
import { normalizeUsername, usernameError } from "@/lib/username";

describe("pseudo", () => {
  it("normalise : @ retiré, minuscules, espaces autour", () => {
    expect(normalizeUsername("  @Emmaa_ ")).toBe("emmaa_");
  });
  it("valide les mêmes règles que l'API", () => {
    expect(usernameError("emma_42")).toBeNull();
    expect(usernameError("@EMMA")).toBeNull();
    expect(usernameError("em")).toMatch(/court/);
    expect(usernameError("a".repeat(21))).toMatch(/long/);
    expect(usernameError("em ma")).toMatch(/Lettres/);
    expect(usernameError("émma")).toMatch(/Lettres/);
  });
});
