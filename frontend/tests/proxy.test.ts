// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

function call(path: string, signedIn: boolean) {
  const req = new NextRequest(`http://localhost:3001${path}`, {
    headers: signedIn ? { cookie: "sf_session=1" } : {},
  });
  const res = proxy(req);
  return res.headers.get("location");
}

describe("proxy", () => {
  it("renvoie un visiteur vers la connexion en gardant la destination", () => {
    expect(call("/groups/join?code=ABCD2345", false)).toBe(
      "http://localhost:3001/login?next=%2Fgroups%2Fjoin%3Fcode%3DABCD2345",
    );
  });

  it("laisse passer un visiteur sur les pages publiques", () => {
    expect(call("/login", false)).toBeNull();
    expect(call("/", false)).toBeNull();
  });

  it("renvoie une personne connectée de l'accueil vers la home", () => {
    expect(call("/", true)).toBe("http://localhost:3001/home");
    expect(call("/register", true)).toBe("http://localhost:3001/home");
    expect(call("/profile", true)).toBeNull();
  });
});
