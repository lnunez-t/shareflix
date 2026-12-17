import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { sha256 } from "../src/lib/crypto.js";
import { devOutbox } from "../src/lib/mailer.js";
import { checkPassword } from "../src/lib/passwordPolicy.js";
import { prisma } from "../src/lib/prisma.js";

const app = createApp();
const ORIGIN = "http://localhost:3001";
const STRONG = "Cin3ma-Popcorn!Night";
const STRONG_2 = "Autre#Film-2026xyz";

const post = (path: string, body?: object) =>
  request(app).post(path).set("Origin", ORIGIN).set("Content-Type", "application/json").send(body ?? {});

function cookieValue(res: request.Response, name: string): string | undefined {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  const c = raw?.find((x) => x.startsWith(`${name}=`));
  return c?.split(";")[0]?.slice(name.length + 1) || undefined;
}

async function registerUser(email = "emma@example.com", password = STRONG) {
  return post("/auth/register", {
    name: "Emma Dupont",
    username: email.split("@")[0]!.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
    email,
    password,
    confirmPassword: password,
    acceptTerms: true,
  });
}

function lastResetToken(): string {
  const mail = devOutbox.at(-1)!;
  const match = mail.text.match(/token=([A-Za-z0-9_-]+)/);
  return decodeURIComponent(match![1]!);
}

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "User", "RefreshToken", "PasswordResetToken", "PasswordHistory" CASCADE',
  );
  devOutbox.length = 0;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("politique de mot de passe", () => {
  it.each([
    ["Court1!", "length"],
    ["sansmajuscule1!", "upper"],
    ["SANSMINUSCULE1!", "lower"],
    ["SansChiffre!!x", "digit"],
    ["SansSpecial1234", "special"],
    [" Espace-Debut1", "noEdgeSpaces"],
    ["Aaaa-1111-bbbbX", "noRepeat"],
    ["Password2024!", "notCommon"],
    ["Emma-Secure-2026", "notPersonal"],
  ])("refuse %s (%s)", (pwd, rule) => {
    const { valid, results } = checkPassword(pwd, { email: "emma@example.com", name: "Emma Dupont" });
    expect(valid).toBe(false);
    expect(results.find((r) => r.id === rule)?.ok).toBe(false);
  });

  it("accepte un mot de passe fort", () => {
    expect(checkPassword(STRONG, { email: "emma@example.com", name: "Emma Dupont" }).valid).toBe(true);
  });
});

describe("inscription", () => {
  it("crée le compte, pose des cookies httpOnly et ne renvoie pas le hash", async () => {
    const res = await registerUser();
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("emma@example.com");
    expect(res.body.user.passwordHash).toBeUndefined();
    const cookies = (res.headers["set-cookie"] as unknown as string[]).join("\n");
    expect(cookies).toMatch(/sf_access=.*HttpOnly.*SameSite=Strict/);
    expect(cookies).toMatch(/sf_refresh=.*Path=\/auth.*HttpOnly/);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: "emma@example.com" } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("refuse un mot de passe faible avec la liste des règles échouées", async () => {
    const res = await registerUser("emma@example.com", "faible");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("WEAK_PASSWORD");
    expect(res.body.error.failedRules).toContain("length");
  });

  it("refuse si les mots de passe ne correspondent pas ou CGU non acceptées", async () => {
    const res = await post("/auth/register", {
      name: "Emma",
      username: "emma",
      email: "emma@example.com",
      password: STRONG,
      confirmPassword: STRONG + "x",
      acceptTerms: true,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty("confirmPassword");

    const noTerms = await post("/auth/register", {
      name: "Emma",
      username: "emma",
      email: "emma@example.com",
      password: STRONG,
      confirmPassword: STRONG,
      acceptTerms: false,
    });
    expect(noTerms.status).toBe(400);
    expect(noTerms.body.error.fields).toHaveProperty("acceptTerms");
  });

  it("refuse un e-mail déjà utilisé (insensible à la casse)", async () => {
    await registerUser();
    const res = await registerUser("EMMA@Example.com");
    expect(res.status).toBe(409);
  });
});

describe("protections HTTP", () => {
  it("refuse une origine étrangère (CSRF)", async () => {
    const res = await request(app)
      .post("/auth/login")
      .set("Origin", "https://evil.example")
      .send({ email: "a@b.c", password: "x" });
    expect(res.status).toBe(403);
  });

  it("refuse un POST qui n'est pas du JSON", async () => {
    const res = await request(app)
      .post("/auth/login")
      .set("Origin", ORIGIN)
      .type("form")
      .send("email=a@b.c&password=x");
    expect(res.status).toBe(415);
  });
});

describe("connexion / session", () => {
  it("connecte, donne accès à /me, puis déconnecte", async () => {
    await registerUser();
    const agent = request.agent(app);
    const login = await agent
      .post("/auth/login")
      .set("Origin", ORIGIN)
      .send({ email: "Emma@example.com", password: STRONG });
    expect(login.status).toBe(200);

    const me = await agent.get("/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.name).toBe("Emma Dupont");

    const logout = await agent.post("/auth/logout").set("Origin", ORIGIN).send({});
    expect(logout.status).toBe(204);
    expect((await agent.get("/auth/me")).status).toBe(401);
    expect((await agent.post("/auth/refresh").set("Origin", ORIGIN).send({})).status).toBe(401);
  });

  it("renvoie la même erreur pour un e-mail inconnu et un mauvais mot de passe", async () => {
    await registerUser();
    const a = await post("/auth/login", { email: "inconnu@example.com", password: STRONG });
    const b = await post("/auth/login", { email: "emma@example.com", password: "Mauvais-Mdp-123" });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
  });

  it("verrouille le compte après 5 échecs, même avec le bon mot de passe ensuite", async () => {
    await registerUser();
    for (let i = 0; i < 4; i++) {
      expect((await post("/auth/login", { email: "emma@example.com", password: "Faux-mdp-123!" })).status).toBe(401);
    }
    const fifth = await post("/auth/login", { email: "emma@example.com", password: "Faux-mdp-123!" });
    expect(fifth.status).toBe(423);
    expect(fifth.headers["retry-after"]).toBeDefined();
    const good = await post("/auth/login", { email: "emma@example.com", password: STRONG });
    expect(good.status).toBe(423);
  });

  it("rejette un access token forgé", async () => {
    const res = await request(app).get("/auth/me").set("Cookie", "sf_access=eyJhbGciOiJub25lIn0.e30.");
    expect(res.status).toBe(401);
  });
});

describe("refresh token (rotation + détection de vol)", () => {
  it("tourne le token et révoque toute la famille si un ancien token est rejoué", async () => {
    const reg = await registerUser();
    const r1 = cookieValue(reg, "sf_refresh")!;

    const first = await request(app).post("/auth/refresh").set("Origin", ORIGIN).set("Cookie", `sf_refresh=${r1}`).set("Content-Type", "application/json").send({});
    expect(first.status).toBe(200);
    const r2 = cookieValue(first, "sf_refresh")!;
    expect(r2).not.toBe(r1);

    // Rejeu de r1 après la fenêtre de grâce → vol présumé
    await prisma.refreshToken.update({
      where: { tokenHash: sha256(r1) },
      data: { revokedAt: new Date(Date.now() - 60_000), rotatedAt: new Date(Date.now() - 60_000) },
    });
    const replay = await request(app).post("/auth/refresh").set("Origin", ORIGIN).set("Cookie", `sf_refresh=${r1}`).set("Content-Type", "application/json").send({});
    expect(replay.status).toBe(401);

    // r2 (le légitime) est aussi révoqué
    const after = await request(app).post("/auth/refresh").set("Origin", ORIGIN).set("Cookie", `sf_refresh=${r2}`).set("Content-Type", "application/json").send({});
    expect(after.status).toBe(401);
  });

  it("refuse un refresh token expiré", async () => {
    const reg = await registerUser();
    const r1 = cookieValue(reg, "sf_refresh")!;
    await prisma.refreshToken.update({ where: { tokenHash: sha256(r1) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await request(app).post("/auth/refresh").set("Origin", ORIGIN).set("Cookie", `sf_refresh=${r1}`).set("Content-Type", "application/json").send({});
    expect(res.status).toBe(401);
  });

  it("efface les sessions expirées (et leur IP) à la connexion suivante", async () => {
    const reg = await registerUser();
    const r1 = cookieValue(reg, "sf_refresh")!;
    await prisma.refreshToken.update({ where: { tokenHash: sha256(r1) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const login = await post("/auth/login", { email: "emma@example.com", password: STRONG });
    expect(login.status).toBe(200);
    expect(await prisma.refreshToken.count({ where: { tokenHash: sha256(r1) } })).toBe(0);
    expect(await prisma.refreshToken.count()).toBe(1);
  });
});

describe("mot de passe oublié / réinitialisation", () => {
  it("répond pareil pour un e-mail inconnu, sans envoyer d'e-mail", async () => {
    const res = await post("/auth/forgot-password", { email: "personne@example.com" });
    expect(res.status).toBe(202);
    expect(devOutbox).toHaveLength(0);
  });

  it("parcours complet : lien → nouveau mot de passe → anciennes sessions coupées → connexion", async () => {
    const reg = await registerUser();
    const oldAccess = cookieValue(reg, "sf_access")!;
    const oldRefresh = cookieValue(reg, "sf_refresh")!;

    const forgot = await post("/auth/forgot-password", { email: "emma@example.com" });
    expect(forgot.status).toBe(202);
    await new Promise((r) => setTimeout(r, 50));
    const token = lastResetToken();

    // Le token n'est jamais stocké en clair
    const stored = await prisma.passwordResetToken.findFirstOrThrow();
    expect(stored.tokenHash).toBe(sha256(token));
    expect(stored.tokenHash).not.toBe(token);

    expect((await post("/auth/reset-password/verify", { token })).status).toBe(200);

    const reset = await post("/auth/reset-password", { token, password: STRONG_2, confirmPassword: STRONG_2 });
    expect(reset.status).toBe(200);

    // Lien à usage unique
    const again = await post("/auth/reset-password", { token, password: "Encore#Un-Autre-99", confirmPassword: "Encore#Un-Autre-99" });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe("INVALID_RESET_TOKEN");

    // Les anciennes sessions sont mortes
    expect((await request(app).get("/auth/me").set("Cookie", `sf_access=${oldAccess}`)).status).toBe(401);
    expect((await request(app).post("/auth/refresh").set("Origin", ORIGIN).set("Cookie", `sf_refresh=${oldRefresh}`).set("Content-Type", "application/json").send({})).status).toBe(401);

    // Ancien mot de passe refusé, nouveau accepté
    expect((await post("/auth/login", { email: "emma@example.com", password: STRONG })).status).toBe(401);
    expect((await post("/auth/login", { email: "emma@example.com", password: STRONG_2 })).status).toBe(200);

    // E-mail de confirmation envoyé
    expect(devOutbox.at(-1)?.subject).toMatch(/modifié/);
  });

  it("refuse un lien expiré", async () => {
    await registerUser();
    await post("/auth/forgot-password", { email: "emma@example.com" });
    await new Promise((r) => setTimeout(r, 50));
    const token = lastResetToken();
    await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await post("/auth/reset-password", { token, password: STRONG_2, confirmPassword: STRONG_2 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_RESET_TOKEN");
  });

  it("refuse de réutiliser le mot de passe actuel", async () => {
    await registerUser();
    await post("/auth/forgot-password", { email: "emma@example.com" });
    await new Promise((r) => setTimeout(r, 50));
    const res = await post("/auth/reset-password", { token: lastResetToken(), password: STRONG, confirmPassword: STRONG });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("PASSWORD_REUSED");
  });

  it("une nouvelle demande invalide le lien précédent", async () => {
    await registerUser();
    await post("/auth/forgot-password", { email: "emma@example.com" });
    await new Promise((r) => setTimeout(r, 50));
    const first = lastResetToken();
    await prisma.passwordResetToken.updateMany({ data: { createdAt: new Date(Date.now() - 120_000) } }); // passe le cooldown
    await post("/auth/forgot-password", { email: "emma@example.com" });
    await new Promise((r) => setTimeout(r, 50));
    const res = await post("/auth/reset-password", { token: first, password: STRONG_2, confirmPassword: STRONG_2 });
    expect(res.status).toBe(400);
  });
});

describe("expiration du mot de passe", () => {
  it("force le changement quand le mot de passe a expiré", async () => {
    await registerUser();
    await prisma.user.update({ where: { email: "emma@example.com" }, data: { passwordExpiresAt: new Date(Date.now() - 1000) } });

    const login = await post("/auth/login", { email: "emma@example.com", password: STRONG });
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe("PASSWORD_EXPIRED");
    expect(cookieValue(login, "sf_access")).toBeUndefined();

    const reset = await post("/auth/reset-password", {
      token: login.body.error.resetToken,
      password: STRONG_2,
      confirmPassword: STRONG_2,
    });
    expect(reset.status).toBe(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: "emma@example.com" } });
    expect(user.passwordExpiresAt.getTime()).toBeGreaterThan(Date.now() + 89 * 24 * 3600 * 1000);
    expect((await post("/auth/login", { email: "emma@example.com", password: STRONG_2 })).status).toBe(200);
  });
});

describe("course entre onglets", () => {
  it("un token tout juste tourné renvoie 409 sans révoquer la session", async () => {
    const reg = await registerUser();
    const r1 = cookieValue(reg, "sf_refresh")!;
    const refresh = (tok: string) =>
      request(app).post("/auth/refresh").set("Origin", ORIGIN).set("Cookie", `sf_refresh=${tok}`).set("Content-Type", "application/json").send({});
    const first = await refresh(r1);
    const r2 = cookieValue(first, "sf_refresh")!;
    expect((await refresh(r1)).status).toBe(409);
    expect((await refresh(r2)).status).toBe(200);
  });
});

describe("indicateur de session (sf_session)", () => {
  it("posé à l'inscription, non httpOnly et Lax ; effacé à la déconnexion", async () => {
    const reg = await registerUser();
    expect(cookieValue(reg, "sf_session")).toBe("1");
    const raw = (reg.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("sf_session="))!;
    expect(raw).not.toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Lax/i);

    const out = await post("/auth/logout");
    const cleared = (out.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("sf_session="))!;
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
  });
});

describe("confirmation de l'adresse e-mail", () => {
  function lastVerifyToken(): string {
    const mail = [...devOutbox].reverse().find((m) => m.subject.includes("Confirme"))!;
    return mail.text.match(/verify-email\?token=([A-Za-z0-9_-]+)/)![1]!;
  }

  it("lien envoyé à l'inscription, usage unique, l'adresse devient confirmée", async () => {
    const reg = await registerUser();
    expect(reg.body.user.emailVerified).toBe(false);
    const token = lastVerifyToken();

    const stored = await prisma.emailVerificationToken.findFirst();
    expect(stored!.tokenHash).toBe(sha256(token)); // jamais en clair en base

    expect((await post("/auth/verify-email", { token })).status).toBe(200);
    expect((await post("/auth/verify-email", { token })).status).toBe(400);

    const user = await prisma.user.findUniqueOrThrow({ where: { email: "emma@example.com" } });
    expect(user.emailVerifiedAt).not.toBeNull();
  });

  it("renvoi : un seul lien actif, délai d'une minute, inutile une fois confirmé", async () => {
    const reg = await registerUser();
    const access = cookieValue(reg, "sf_access")!;
    const resend = () =>
      request(app).post("/auth/resend-verification").set("Origin", ORIGIN).set("Cookie", `sf_access=${access}`);

    const tooSoon = await resend();
    expect(tooSoon.status).toBe(429);

    await prisma.emailVerificationToken.updateMany({ data: { createdAt: new Date(Date.now() - 120_000) } });
    const first = lastVerifyToken();
    expect((await resend()).status).toBe(202);
    expect(await prisma.emailVerificationToken.count()).toBe(1);
    expect((await post("/auth/verify-email", { token: first })).status).toBe(400); // l'ancien lien ne marche plus

    expect((await post("/auth/verify-email", { token: lastVerifyToken() })).status).toBe(200);
    const again = await resend();
    expect(again.status).toBe(200);
    expect(again.body.alreadyVerified).toBe(true);
  });
});

describe("IP du visiteur (/health/ip)", () => {
  it("ignore les en-têtes d'IP hors Vercel (impossible de choisir son IP)", async () => {
    const res = await request(app).get("/health/ip").set("X-Real-IP", "203.0.113.7");
    expect(res.status).toBe(200);
    expect(res.body.source).toBe("req.ip");
    expect(res.body.ip).not.toBe("203.0.113.7");
  });

  it("sur Vercel, lit l'IP posée par Vercel", async () => {
    process.env.VERCEL = "1";
    try {
      const res = await request(app)
        .get("/health/ip")
        .set("X-Vercel-Forwarded-For", "198.51.100.4, 10.0.0.1")
        .set("X-Real-IP", "203.0.113.7");
      expect(res.body).toEqual({ ip: "198.51.100.4", source: "x-vercel-forwarded-for" });
    } finally {
      delete process.env.VERCEL;
    }
  });
});
