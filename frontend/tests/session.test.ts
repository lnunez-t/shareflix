import { describe, expect, it } from "vitest";
import { isProtectedPath, safeNext } from "@/lib/session";

describe("isProtectedPath", () => {
  it("reconnaît les écrans connectés, pas les pages publiques", () => {
    expect(isProtectedPath("/home")).toBe(true);
    expect(isProtectedPath("/groups/123/x")).toBe(true);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/homepage")).toBe(false);
    expect(isProtectedPath("/verify-email")).toBe(false);
  });
});

describe("safeNext (pas de redirection ouverte)", () => {
  it("garde un chemin interne avec sa query", () => {
    expect(safeNext("/groups/join?code=ABCD2345")).toBe("/groups/join?code=ABCD2345");
  });
  it.each([null, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/login", "/"])(
    "refuse %s",
    (value) => {
      expect(safeNext(value)).toBe("/home");
    },
  );
});
