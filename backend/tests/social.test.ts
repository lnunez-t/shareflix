import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { clearTmdbCache } from "../src/lib/tmdb.js";

const app = createApp();
const ORIGIN = "http://localhost:3001";
const PASSWORD = "Cin3ma-Popcorn!Night";

// ---------- TMDB simulé ----------

const tmdbCalls: string[] = [];
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  if (url.hostname !== "api.themoviedb.org") return realFetch(input, init);
  tmdbCalls.push(url.pathname);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  const detail = url.pathname.match(/^\/3\/(movie|tv)\/(\d+)$/);
  if (detail) {
    const id = Number(detail[2]);
    if (id === 404) return json({ status_message: "not found" }, 404);
    const isMovie = detail[1] === "movie";
    return json({
      id,
      ...(isMovie ? { title: `Film ${id}`, release_date: "2024-02-28", runtime: 166 } : { name: `Série ${id}`, first_air_date: "2022-06-23", number_of_seasons: 3 }),
      poster_path: `/poster${id}.jpg`,
      backdrop_path: `/backdrop${id}.jpg`,
      overview: "Synopsis",
      vote_average: 8.6,
      vote_count: 1000,
      genres: [{ id: 878, name: "Science-Fiction" }],
      videos: { results: [{ key: "yt123", site: "YouTube", type: "Trailer", iso_639_1: "fr" }] },
      credits: { cast: [{ name: "Timothée", character: "Paul", profile_path: null }], crew: [{ name: "Denis", job: "Director" }] },
    });
  }
  if (url.pathname === "/3/trending/all/week") {
    return json({
      page: 1,
      total_pages: 1,
      results: [
        { id: 1, media_type: "movie", title: "Oppenheimer", release_date: "2023-07-19", poster_path: "/o.jpg", vote_average: 8.1, vote_count: 10 },
        { id: 2, media_type: "tv", name: "The Last of Us", first_air_date: "2023-01-15", poster_path: "/t.jpg", vote_average: 8.6, vote_count: 10 },
        { id: 3, media_type: "person", name: "Quelqu'un" },
      ],
    });
  }
  return json({ status_message: "unknown" }, 404);
});

// ---------- Helpers ----------

type Agent = ReturnType<typeof request.agent>;

async function newUser(name: string, email: string) {
  const agent = request.agent(app);
  const res = await agent
    .post("/auth/register")
    .set("Origin", ORIGIN)
    .send({ name, username: email.split("@")[0]!.padEnd(3, "_"), email, password: PASSWORD, confirmPassword: PASSWORD, acceptTerms: true });
  expect(res.status).toBe(201);
  return { agent, id: res.body.user.id as string };
}

const send = (agent: Agent, method: "post" | "put" | "patch" | "delete", path: string, body?: object) => {
  const r = agent[method](path).set("Origin", ORIGIN);
  return body ? r.send(body) : r;
};

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE "User", "Media", "Group" CASCADE');
  clearTmdbCache();
  tmdbCalls.length = 0;
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ---------- Tests ----------

describe("catalogue", () => {
  it("exige d'être connecté", async () => {
    expect((await request(app).get("/catalog/trending")).status).toBe(401);
  });

  it("normalise les tendances et ignore les personnes", async () => {
    const { agent } = await newUser("Emma Dupont", "emma@example.com");
    const res = await agent.get("/catalog/trending");
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([
      { mediaType: "movie", tmdbId: 1, title: "Oppenheimer", year: 2023, posterPath: "/o.jpg", rating: 8.1 },
      { mediaType: "tv", tmdbId: 2, title: "The Last of Us", year: 2023, posterPath: "/t.jpg", rating: 8.6 },
    ]);
  });

  it("met en cache les appels TMDB et valide les paramètres", async () => {
    const { agent } = await newUser("Emma Dupont", "emma@example.com");
    await agent.get("/catalog/trending");
    await agent.get("/catalog/trending");
    expect(tmdbCalls.filter((p) => p === "/3/trending/all/week")).toHaveLength(1);
    expect((await agent.get("/catalog/person/1")).status).toBe(400);
    expect((await agent.get("/catalog/movie/404")).status).toBe(404);
  });

  it("fiche : détails, bande-annonce, réalisateur", async () => {
    const { agent } = await newUser("Emma Dupont", "emma@example.com");
    const res = await agent.get("/catalog/movie/693134");
    expect(res.status).toBe(200);
    expect(res.body.media).toMatchObject({ title: "Film 693134", year: 2024, runtime: 166, trailerKey: "yt123", directors: ["Denis"] });
    expect(res.body.social).toMatchObject({ watched: false, myReview: null, lists: [], groups: [] });
  });
});

describe("groupes", () => {
  async function setupGroup() {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const chloe = await newUser("Chloé Martin", "chloe@example.com");
    const created = await send(emma.agent, "post", "/groups", { name: "Soirée Girls" });
    expect(created.status).toBe(201);
    const groupId = created.body.group.id as string;
    const detail = await emma.agent.get(`/groups/${groupId}`);
    const joined = await send(chloe.agent, "post", "/groups/join", { code: detail.body.group.inviteCode.toLowerCase() });
    expect(joined.status).toBe(201);
    return { emma, chloe, groupId };
  }

  it("un non-membre ne voit rien (404) et un code invalide est refusé", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const intruder = await newUser("Intrus Nul", "intrus@example.com");
    const { body } = await send(emma.agent, "post", "/groups", { name: "Privé" });
    expect((await intruder.agent.get(`/groups/${body.group.id}`)).status).toBe(404);
    expect((await intruder.agent.get(`/groups/${body.group.id}/proposals`)).status).toBe(404);
    expect((await send(intruder.agent, "post", `/groups/${body.group.id}/proposals`, { mediaType: "movie", tmdbId: 1 })).status).toBe(404);
    expect((await send(intruder.agent, "post", "/groups/join", { code: "ZZZZZZZZ" })).status).toBe(404);
    expect((await intruder.agent.get("/groups/pas-un-uuid")).status).toBe(404);
  });

  it("rejoindre via code ; les membres ne voient pas les e-mails", async () => {
    const { emma, groupId } = await setupGroup();
    const res = await emma.agent.get(`/groups/${groupId}`);
    expect(res.body.group.members).toHaveLength(2);
    expect(JSON.stringify(res.body)).not.toContain("@example.com");
    const notifs = await emma.agent.get("/me/notifications");
    expect(notifs.body.notifications[0]).toMatchObject({ type: "MEMBER_JOINED", actor: { name: "Chloé Martin" } });
  });

  it("proposer, liker, classer, marquer comme vu", async () => {
    const { emma, chloe, groupId } = await setupGroup();

    const p1 = await send(chloe.agent, "post", `/groups/${groupId}/proposals`, { mediaType: "movie", tmdbId: 10, title: "Titre forgé" });
    expect(p1.status).toBe(201);
    expect(p1.body.proposal.media.title).toBe("Film 10"); // le titre vient de TMDB, pas du client
    expect(p1.body.proposal).toMatchObject({ likes: 1, liked: true }); // la personne qui propose aime son titre

    const p2 = await send(emma.agent, "post", `/groups/${groupId}/proposals`, { mediaType: "tv", tmdbId: 20 });
    expect((await send(emma.agent, "post", `/groups/${groupId}/proposals`, { mediaType: "tv", tmdbId: 20 })).status).toBe(409);

    // Emma like la proposition de Chloé → 2 likes, Chloé est notifiée
    const like = await send(emma.agent, "put", `/groups/${groupId}/proposals/${p1.body.proposal.id}/like`, { liked: true });
    expect(like.body.proposal).toMatchObject({ likes: 2, liked: true });
    expect(like.body.proposal.likers).toHaveLength(2);
    const chloeNotifs = await chloe.agent.get("/me/notifications");
    expect(chloeNotifs.body.notifications.map((n: { type: string }) => n.type)).toEqual(expect.arrayContaining(["PROPOSAL", "VOTE"]));

    // Emma retire son propre like de sa série → 0 like
    await send(emma.agent, "put", `/groups/${groupId}/proposals/${p2.body.proposal.id}/like`, { liked: false });
    expect((await send(chloe.agent, "put", `/groups/${groupId}/proposals/${p2.body.proposal.id}/like`, { liked: "oui" })).status).toBe(400);
    expect((await send(chloe.agent, "put", `/groups/${groupId}/proposals/${p2.body.proposal.id}/vote`, { value: 1 })).status).toBe(404);

    const list = await chloe.agent.get(`/groups/${groupId}/proposals?tab=toWatch`);
    expect(list.body.proposals.map((p: { likes: number }) => p.likes)).toEqual([2, 0]);

    // Chloé ne peut pas supprimer la proposition d'Emma… mais Emma (créatrice) peut supprimer celle de Chloé
    expect((await send(chloe.agent, "delete", `/groups/${groupId}/proposals/${p2.body.proposal.id}`)).status).toBe(403);

    // Marquer comme vu
    const watched = await send(chloe.agent, "patch", `/groups/${groupId}/proposals/${p1.body.proposal.id}`, { status: "WATCHED" });
    expect(watched.body.proposal.status).toBe("WATCHED");
    expect((await chloe.agent.get(`/groups/${groupId}/proposals?tab=watched`)).body.proposals).toHaveLength(1);

    const home = await emma.agent.get("/me/home");
    expect(home.body.groups[0]).toMatchObject({ name: "Soirée Girls", memberCount: 2, toWatchCount: 1 });
    expect(home.body.toWatch[0]).toMatchObject({ media: { title: "Série 20" }, group: { name: "Soirée Girls" } });

    expect((await send(emma.agent, "delete", `/groups/${groupId}/proposals/${p1.body.proposal.id}`)).status).toBe(204);
  });

  it("seule la créatrice gère le groupe ; en partant elle transmet la propriété", async () => {
    const { emma, chloe, groupId } = await setupGroup();
    expect((await send(chloe.agent, "patch", `/groups/${groupId}`, { name: "Piraté" })).status).toBe(403);
    expect((await send(chloe.agent, "post", `/groups/${groupId}/invite-code`)).status).toBe(403);
    expect((await send(chloe.agent, "delete", `/groups/${groupId}`)).status).toBe(403);

    expect((await send(emma.agent, "post", `/groups/${groupId}/leave`)).status).toBe(204);
    const res = await chloe.agent.get(`/groups/${groupId}`);
    expect(res.body.group.role).toBe("OWNER");
    expect((await emma.agent.get(`/groups/${groupId}`)).status).toBe(404);

    expect((await send(chloe.agent, "post", `/groups/${groupId}/leave`)).status).toBe(204);
    expect(await prisma.group.count()).toBe(0); // dernier membre parti → groupe supprimé
  });
});

describe("listes", () => {
  it("privée par défaut, publique = consultable et suivable", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const tom = await newUser("Tom Durand", "tom@example.com");

    const created = await send(emma.agent, "post", "/lists", { name: "À voir absolument" });
    const listId = created.body.list.id;
    expect((await send(emma.agent, "post", `/lists/${listId}/items`, { mediaType: "movie", tmdbId: 5 })).status).toBe(201);
    expect((await send(emma.agent, "post", `/lists/${listId}/items`, { mediaType: "movie", tmdbId: 5 })).status).toBe(201); // idempotent

    expect((await tom.agent.get(`/lists/${listId}`)).status).toBe(404);
    expect((await send(tom.agent, "post", `/lists/${listId}/items`, { mediaType: "movie", tmdbId: 6 })).status).toBe(404);
    expect((await send(tom.agent, "post", `/lists/${listId}/follow`)).status).toBe(404);

    await send(emma.agent, "patch", `/lists/${listId}`, { isPublic: true });
    const seen = await tom.agent.get(`/lists/${listId}`);
    expect(seen.status).toBe(200);
    expect(seen.body.list).toMatchObject({ itemCount: 1, isOwner: false, following: false });
    expect((await send(tom.agent, "post", `/lists/${listId}/follow`)).status).toBe(204);
    expect((await tom.agent.get("/lists?tab=followed")).body.lists).toHaveLength(1);

    // Redevenue privée : Tom perd l'accès et l'abonnement
    await send(emma.agent, "patch", `/lists/${listId}`, { isPublic: false });
    expect((await tom.agent.get("/lists?tab=followed")).body.lists).toHaveLength(0);
    expect((await tom.agent.delete(`/lists/${listId}`).set("Origin", ORIGIN)).status).toBe(404);

    const mine = await emma.agent.get("/lists");
    expect(mine.body.lists[0]).toMatchObject({ name: "À voir absolument", itemCount: 1, preview: [{ title: "Film 5" }] });
    expect((await send(emma.agent, "delete", `/lists/${listId}/media/movie/5`)).status).toBe(204);
    expect((await emma.agent.get(`/lists/${listId}`)).body.list.itemCount).toBe(0);
  });
});

describe("avis, vus et profils", () => {
  it("avis visibles par les membres de mes groupes + recommandations", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const ines = await newUser("Inès Leroy", "ines@example.com");
    const stranger = await newUser("Inconnu Total", "x@example.com");
    const g = await send(emma.agent, "post", "/groups", { name: "Ciné" });
    const code = (await emma.agent.get(`/groups/${g.body.group.id}`)).body.group.inviteCode;
    await send(ines.agent, "post", "/groups/join", { code });

    expect((await send(ines.agent, "put", "/catalog/movie/7/review", { rating: 9, comment: "Génial" })).status).toBe(200);
    expect((await send(ines.agent, "put", "/catalog/movie/7/review", { rating: 11 })).status).toBe(400);
    await send(stranger.agent, "put", "/catalog/movie/7/review", { rating: 2, comment: "Bof" });

    const res = await emma.agent.get("/catalog/movie/7");
    expect(res.body.social.reviews).toHaveLength(1); // pas l'avis de l'inconnu
    expect(res.body.social.reviewStats).toEqual({ count: 2, average: 5.5 });
    expect(res.body.social.recommendedBy).toEqual([{ id: ines.id, name: "Inès Leroy", username: "ines", avatarUrl: null }]);

    await send(emma.agent, "put", "/catalog/movie/7/watched", { watched: true });
    await send(emma.agent, "put", "/catalog/tv/8/watched", { watched: true });
    const profile = await emma.agent.get("/me/profile");
    expect(profile.body.stats).toMatchObject({ moviesWatched: 1, showsWatched: 1 });
    expect(profile.body.recent).toHaveLength(2);

    // Profil d'un membre : visible si groupe commun, sans e-mail ; sinon 404
    const inesProfile = await emma.agent.get(`/users/${ines.id}`);
    expect(inesProfile.status).toBe(200);
    expect(JSON.stringify(inesProfile.body)).not.toContain("@");
    expect((await emma.agent.get(`/users/${stranger.id}`)).status).toBe(404);
  });

  it("modifie nom et bio", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const res = await send(emma.agent, "patch", "/me/profile", { name: "Emma D.", bio: "Cinéphile" });
    expect(res.body.profile).toMatchObject({ name: "Emma D.", bio: "Cinéphile" });
    expect((await send(emma.agent, "patch", "/me/profile", { bio: "x".repeat(161) })).status).toBe(400);
  });
});

describe("changement de mot de passe connecté", () => {
  it("exige l'actuel, coupe les autres sessions, garde l'appareil courant", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const other = request.agent(app);
    await other.post("/auth/login").set("Origin", ORIGIN).send({ email: "emma@example.com", password: PASSWORD });
    expect((await other.get("/auth/me")).status).toBe(200);

    const NEW = "Autre#Film-2026xyz";
    expect((await send(emma.agent, "post", "/auth/change-password", { currentPassword: "Mauvais-123!", password: NEW, confirmPassword: NEW })).body.error.code).toBe("WRONG_PASSWORD");
    expect((await send(emma.agent, "post", "/auth/change-password", { currentPassword: PASSWORD, password: "faible", confirmPassword: "faible" })).body.error.code).toBe("WEAK_PASSWORD");

    const ok = await send(emma.agent, "post", "/auth/change-password", { currentPassword: PASSWORD, password: NEW, confirmPassword: NEW });
    expect(ok.status).toBe(200);
    expect((await emma.agent.get("/auth/me")).status).toBe(200); // appareil courant : toujours connecté
    expect((await other.get("/auth/me")).status).toBe(401); // autre appareil : déconnecté
    expect((await other.post("/auth/refresh").set("Origin", ORIGIN).send({})).status).toBe(401);
  });
});

describe("CSRF", () => {
  it("accepte un DELETE sans corps depuis le front, refuse un formulaire", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const { body } = await send(emma.agent, "post", "/lists", { name: "Test" });
    const form = await emma.agent.delete(`/lists/${body.list.id}`).set("Origin", ORIGIN).type("form").send("x=1");
    expect(form.status).toBe(415);
    expect((await emma.agent.delete(`/lists/${body.list.id}`).set("Origin", ORIGIN)).status).toBe(204);
  });
});

// ---------- Pseudo et photos ----------

// Plus petit PNG valide (1×1 transparent).
const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

describe("pseudo", () => {
  it("est enregistré en minuscules à l'inscription et doit être unique", async () => {
    const agent = request.agent(app);
    const res = await agent
      .post("/auth/register")
      .set("Origin", ORIGIN)
      .send({ name: "Emma Dupont", username: "@Emmaa_", email: "emma@example.com", password: PASSWORD, confirmPassword: PASSWORD, acceptTerms: true });
    expect(res.status).toBe(201);
    expect(res.body.user.username).toBe("emmaa_");

    const dup = await request(app)
      .post("/auth/register")
      .set("Origin", ORIGIN)
      .send({ name: "Autre Emma", username: "EMMAA_", email: "autre@example.com", password: PASSWORD, confirmPassword: PASSWORD, acceptTerms: true });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("USERNAME_TAKEN");
  });

  it("refuse un pseudo invalide", async () => {
    const res = await request(app)
      .post("/auth/register")
      .set("Origin", ORIGIN)
      .send({ name: "Emma Dupont", username: "em ma!", email: "emma@example.com", password: PASSWORD, confirmPassword: PASSWORD, acceptTerms: true });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty("username");
  });

  it("se modifie depuis le profil, sans prendre celui d'un autre", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    await newUser("Chloé Martin", "chloe@example.com");

    const ok = await send(emma.agent, "patch", "/me/profile", { username: "Emma_Films" });
    expect(ok.status).toBe(200);
    expect(ok.body.profile.username).toBe("emma_films");

    const same = await send(emma.agent, "patch", "/me/profile", { username: "emma_films" });
    expect(same.status).toBe(200);

    const taken = await send(emma.agent, "patch", "/me/profile", { username: "chloe" });
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe("USERNAME_TAKEN");
  });
});

describe("photos de profil et de groupe", () => {
  it("photo de profil : envoi, lecture par un membre d'un groupe commun, 404 pour les autres", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const chloe = await newUser("Chloé Martin", "chloe@example.com");
    const stranger = await newUser("Intrus Nul", "intrus@example.com");

    const up = await send(emma.agent, "put", "/me/avatar", { image: PNG_1PX });
    expect(up.status).toBe(200);
    expect(up.body.avatarUrl).toMatch(new RegExp(`^/users/${emma.id}/avatar\\?v=\\d+$`));

    const me = await emma.agent.get("/auth/me");
    expect(me.body.user.avatarUrl).toBe(up.body.avatarUrl);

    const own = await emma.agent.get(`/users/${emma.id}/avatar`);
    expect(own.status).toBe(200);
    expect(own.headers["content-type"]).toBe("image/png");
    expect(own.headers["x-content-type-options"]).toBe("nosniff");

    expect((await stranger.agent.get(`/users/${emma.id}/avatar`)).status).toBe(404);

    const { body } = await send(emma.agent, "post", "/groups", { name: "Soirée" });
    const group = await emma.agent.get(`/groups/${body.group.id}`);
    await send(chloe.agent, "post", "/groups/join", { code: group.body.group.inviteCode });
    expect((await chloe.agent.get(`/users/${emma.id}/avatar`)).status).toBe(200);

    const members = await chloe.agent.get(`/groups/${body.group.id}`);
    expect(members.body.group.members.find((m: { id: string }) => m.id === emma.id).avatarUrl).toBe(up.body.avatarUrl);

    expect((await send(emma.agent, "delete", "/me/avatar")).status).toBe(204);
    expect((await emma.agent.get(`/users/${emma.id}/avatar`)).status).toBe(404);
  });

  it("refuse un contenu qui n'est pas une image ou dont le type ne correspond pas", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const html = Buffer.from("<script>alert(1)</script>").toString("base64");
    const fake = await send(emma.agent, "put", "/me/avatar", { image: `data:image/png;base64,${html}` });
    expect(fake.status).toBe(400);
    expect(fake.body.error.code).toBe("INVALID_IMAGE");

    const mismatch = await send(emma.agent, "put", "/me/avatar", { image: PNG_1PX.replace("image/png", "image/jpeg") });
    expect(mismatch.status).toBe(400);

    const svg = await send(emma.agent, "put", "/me/avatar", { image: "data:image/svg+xml;base64,PHN2Zz4=" });
    expect(svg.status).toBe(400);
  });

  it("refuse une image trop lourde", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const big = Buffer.alloc(600 * 1024, 0);
    big.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const res = await send(emma.agent, "put", "/me/avatar", { image: `data:image/png;base64,${big.toString("base64")}` });
    expect(res.status).toBe(413);
  });

  it("photo de groupe : modifiable par le créateur seulement, visible par les membres seulement", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const chloe = await newUser("Chloé Martin", "chloe@example.com");
    const stranger = await newUser("Intrus Nul", "intrus@example.com");
    const { body } = await send(emma.agent, "post", "/groups", { name: "Soirée" });
    const id = body.group.id as string;
    const group = await emma.agent.get(`/groups/${id}`);
    await send(chloe.agent, "post", "/groups/join", { code: group.body.group.inviteCode });

    expect((await send(chloe.agent, "put", `/groups/${id}/photo`, { image: PNG_1PX })).status).toBe(403);
    const up = await send(emma.agent, "put", `/groups/${id}/photo`, { image: PNG_1PX });
    expect(up.status).toBe(200);

    const list = await chloe.agent.get("/groups");
    expect(list.body.groups[0].photoUrl).toBe(up.body.photoUrl);
    expect((await chloe.agent.get(`/groups/${id}/photo`)).status).toBe(200);
    expect((await stranger.agent.get(`/groups/${id}/photo`)).status).toBe(404);

    expect((await send(emma.agent, "delete", `/groups/${id}/photo`)).status).toBe(204);
    expect((await chloe.agent.get(`/groups/${id}`)).body.group.photoUrl).toBeNull();
  });

  it("garde la limite de 10 Ko sur les autres routes", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const res = await send(emma.agent, "patch", "/me/profile", { bio: "x".repeat(20_000) });
    expect(res.status).toBe(413);
  });
});

describe("mes données (RGPD)", () => {
  it("export : toutes mes données, sans secret", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    await send(emma.agent, "put", "/me/avatar", { image: PNG_1PX });
    await send(emma.agent, "post", "/groups", { name: "Soirée" });
    await send(emma.agent, "post", "/lists", { name: "À voir" });

    const res = await emma.agent.get("/me/export");
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toMatch(/attachment; filename="shareflix-export-\d{4}-\d{2}-\d{2}\.json"/);
    expect(res.body).toMatchObject({ email: "emma@example.com", username: "emma", format: "shareflix-export/1" });
    expect(res.body.memberships[0]).toMatchObject({ role: "OWNER", group: { name: "Soirée" } });
    expect(res.body.lists[0].name).toBe("À voir");
    expect(res.body.avatar).toMatch(/^data:image\/png;base64,/);
    expect(res.body.activeSessions).toHaveLength(1);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toMatch(/passwordHash|tokenHash|argon2/);
  });

  it("suppression : mot de passe exigé, groupes transmis ou supprimés, session coupée", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const chloe = await newUser("Chloé Martin", "chloe@example.com");
    const shared = (await send(emma.agent, "post", "/groups", { name: "Partagé" })).body.group.id as string;
    const alone = (await send(emma.agent, "post", "/groups", { name: "Solo" })).body.group.id as string;
    const code = (await emma.agent.get(`/groups/${shared}`)).body.group.inviteCode;
    await send(chloe.agent, "post", "/groups/join", { code });

    const wrong = await send(emma.agent, "delete", "/me", { password: "pas le bon" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe("WRONG_PASSWORD");

    const ok = await send(emma.agent, "delete", "/me", { password: PASSWORD });
    expect(ok.status).toBe(204);

    expect(await prisma.user.findUnique({ where: { email: "emma@example.com" } })).toBeNull();
    expect(await prisma.group.findUnique({ where: { id: alone } })).toBeNull();
    const group = await chloe.agent.get(`/groups/${shared}`);
    expect(group.body.group.role).toBe("OWNER");
    expect(group.body.group.members).toHaveLength(1);

    expect((await emma.agent.get("/me/profile")).status).toBe(401);
    const login = await request(app).post("/auth/login").set("Origin", ORIGIN).send({ email: "emma@example.com", password: PASSWORD });
    expect(login.status).toBe(401);
  });
});

describe("notifications : suivi de liste, pagination, temps réel", () => {
  it("prévient le propriétaire quand on suit sa liste, une seule fois par 24 h", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const tom = await newUser("Tom Durand", "tom@example.com");
    const list = (await send(emma.agent, "post", "/lists", { name: "Cultes", isPublic: true })).body.list;

    await send(tom.agent, "post", `/lists/${list.id}/follow`);
    await send(tom.agent, "post", `/lists/${list.id}/follow`); // déjà suivie
    await send(tom.agent, "delete", `/lists/${list.id}/follow`);
    await send(tom.agent, "post", `/lists/${list.id}/follow`); // re-suivie

    const { body } = await emma.agent.get("/me/notifications");
    expect(body.notifications).toHaveLength(1);
    expect(body.notifications[0]).toMatchObject({ type: "LIST_FOLLOW", list: { id: list.id, name: "Cultes" }, actor: { username: "tom" } });
  });

  it("pagine par curseur", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const tom = await newUser("Tom Durand", "tom@example.com");
    const me = await prisma.user.findUniqueOrThrow({ where: { email: "emma@example.com" } });
    await prisma.notification.createMany({
      data: Array.from({ length: 65 }, (_, i) => ({
        userId: me.id,
        actorId: tom.id,
        type: "MEMBER_JOINED" as const,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
      })),
    });

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res: request.Response = await emma.agent.get(`/me/notifications${cursor ? `?cursor=${cursor}` : ""}`);
      seen.push(...res.body.notifications.map((n: { id: string }) => n.id));
      cursor = res.body.nextCursor;
      pages++;
    } while (cursor);
    expect(pages).toBe(3);
    expect(new Set(seen).size).toBe(65);
    expect((await emma.agent.get("/me/notifications?cursor=pas-un-uuid")).status).toBe(400);
  });

  it("flux temps réel : nombre de non-lus à l'ouverture puis à chaque notification", async () => {
    const emma = await request(app)
      .post("/auth/register")
      .set("Origin", ORIGIN)
      .send({ name: "Emma Dupont", username: "emma", email: "emma@example.com", password: PASSWORD, confirmPassword: PASSWORD, acceptTerms: true });
    const cookie = (emma.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("sf_access="))!.split(";")[0]!;
    const tom = await newUser("Tom Durand", "tom@example.com");
    const list = (await request(app).post("/lists").set("Origin", ORIGIN).set("Cookie", cookie).send({ name: "Cultes", isPublic: true })).body.list;

    const server = app.listen(0);
    const { port } = server.address() as import("node:net").AddressInfo;
    const controller = new AbortController();
    try {
      const res = await realFetch(`http://127.0.0.1:${port}/me/events`, { headers: { Cookie: cookie }, signal: controller.signal });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toMatch(/^text\/event-stream/);
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const nextEvent = async () => {
        while (!/event: notification\ndata: .*\n\n/.test(buffer)) buffer += decoder.decode((await reader.read()).value);
        const match = buffer.match(/event: notification\ndata: (.*)\n\n/)!;
        buffer = buffer.slice(match.index! + match[0].length);
        return JSON.parse(match[1]!);
      };

      expect(await nextEvent()).toEqual({ unread: 0 });
      await send(tom.agent, "post", `/lists/${list.id}/follow`);
      expect(await nextEvent()).toEqual({ unread: 1 });
    } finally {
      controller.abort();
      server.close();
    }
  });

  it("flux temps réel : refusé sans session", async () => {
    expect((await request(app).get("/me/events")).status).toBe(401);
  });
});

describe("propositions : likes stockés et pagination", () => {
  it("le compteur suit les likes (ajout, doublon, retrait)", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const chloe = await newUser("Chloé Martin", "chloe@example.com");
    const groupId = (await send(emma.agent, "post", "/groups", { name: "Groupe" })).body.group.id;
    await send(chloe.agent, "post", "/groups/join", { code: (await emma.agent.get(`/groups/${groupId}`)).body.group.inviteCode });
    const p = (await send(emma.agent, "post", `/groups/${groupId}/proposals`, { mediaType: "movie", tmdbId: 1 })).body.proposal;
    expect(p.likes).toBe(1);

    const like = (liked: boolean) => send(chloe.agent, "put", `/groups/${groupId}/proposals/${p.id}/like`, { liked });
    expect((await like(true)).body.proposal).toMatchObject({ likes: 2, liked: true });
    expect((await like(true)).body.proposal.likes).toBe(2); // déjà liké : pas de double comptage
    expect((await like(false)).body.proposal).toMatchObject({ likes: 1, liked: false });
    expect((await like(false)).body.proposal.likes).toBe(1); // retirer deux fois : pas de négatif
    expect((await prisma.proposal.findUniqueOrThrow({ where: { id: p.id } })).score).toBe(1);

    // Liker / retirer / liker à nouveau ne notifie qu'une fois
    await like(true);
    const notifs = await emma.agent.get("/me/notifications");
    expect(notifs.body.notifications.filter((n: { type: string }) => n.type === "VOTE")).toHaveLength(1);
  });

  it("pagine par 30, triées par likes puis ancienneté", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const groupId = (await send(emma.agent, "post", "/groups", { name: "Groupe" })).body.group.id as string;
    const me = await prisma.user.findUniqueOrThrow({ where: { email: "emma@example.com" } });
    const medias = await Promise.all(
      Array.from({ length: 70 }, (_, i) =>
        prisma.media.create({ data: { mediaType: "movie", tmdbId: 1000 + i, title: `Film ${i}`, genres: [] } }),
      ),
    );
    await prisma.proposal.createMany({
      data: medias.map((m, i) => ({
        groupId,
        mediaId: m.id,
        proposedById: me.id,
        score: i % 7,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
      })),
    });

    const all: { likes: number; createdAt: string }[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const res: request.Response = await emma.agent.get(`/groups/${groupId}/proposals?tab=toWatch&offset=${offset}`);
      expect(res.body.proposals.length).toBeLessThanOrEqual(30);
      all.push(...res.body.proposals);
      offset = res.body.nextOffset;
    }
    expect(all).toHaveLength(70);
    for (let i = 1; i < all.length; i++) {
      const [a, b] = [all[i - 1]!, all[i]!];
      expect(a.likes > b.likes || (a.likes === b.likes && a.createdAt <= b.createdAt)).toBe(true);
    }
  });
});

describe("non-lus (mode sans temps réel)", () => {
  it("GET /me/notifications/unread donne le nombre de non-lus", async () => {
    const emma = await newUser("Emma Dupont", "emma@example.com");
    const tom = await newUser("Tom Durand", "tom@example.com");
    const list = (await send(emma.agent, "post", "/lists", { name: "Cultes", isPublic: true })).body.list;
    expect((await emma.agent.get("/me/notifications/unread")).body).toEqual({ unread: 0 });
    await send(tom.agent, "post", `/lists/${list.id}/follow`);
    expect((await emma.agent.get("/me/notifications/unread")).body).toEqual({ unread: 1 });
    await send(emma.agent, "post", "/me/notifications/read");
    expect((await emma.agent.get("/me/notifications/unread")).body).toEqual({ unread: 0 });
  });
});
