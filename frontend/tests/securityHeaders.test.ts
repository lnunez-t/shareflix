import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

async function csp() {
  const rules = await nextConfig.headers!();
  const header = rules[0]!.headers.find((h) => h.key === "Content-Security-Policy");
  return header!.value;
}

describe("Content-Security-Policy", () => {
  it("bloque l'intégration dans une iframe et les plugins", async () => {
    const value = await csp();
    expect(value).toContain("frame-ancestors 'none'");
    expect(value).toContain("object-src 'none'");
    expect(value).toContain("base-uri 'self'");
  });

  it("n'autorise pas eval hors développement", async () => {
    expect(await csp()).not.toContain("unsafe-eval");
  });

  it("n'autorise que YouTube (sans cookies) en iframe", async () => {
    expect(await csp()).toContain("frame-src https://www.youtube-nocookie.com;");
  });
});
