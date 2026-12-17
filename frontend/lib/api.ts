export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export type User = {
  id: string;
  email: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  passwordExpiresAt: string;
  createdAt: string;
};

/** URL absolue d'une image servie par l'API (photo de profil ou de groupe). */
export function imageSrc(path: string | null | undefined) {
  return path ? `${API_URL}${path}` : null;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public data: Record<string, unknown> = {},
  ) {
    super(message);
  }

  /** Erreurs de validation par champ renvoyées par l'API. */
  get fields(): Record<string, string> {
    return (this.data.fields as Record<string, string>) ?? {};
  }
}

async function rawFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: "include", // cookies httpOnly : les tokens ne sont jamais accessibles en JS
      headers: { "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Impossible de joindre le serveur. Vérifie ta connexion.");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { code, message, ...data } = body.error ?? {};
    throw new ApiError(res.status, code ?? "UNKNOWN", message ?? "Une erreur est survenue.", data);
  }
  return body as T;
}

// Un seul refresh à la fois, partagé entre les requêtes concurrentes.
let refreshing: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      await rawFetch("/auth/refresh", { method: "POST", body: "{}" });
      return true;
    } catch (err) {
      // Un autre onglet vient de renouveler la session : les nouveaux cookies sont déjà posés.
      return err instanceof ApiError && err.code === "REFRESH_RACE";
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

/** Appel API authentifié : en cas d'access token expiré, tente un refresh puis rejoue la requête une fois. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return await rawFetch<T>(path, init);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && !path.startsWith("/auth/refresh")) {
      if (await refreshSession()) return rawFetch<T>(path, init);
    }
    throw err;
  }
}

const post = <T>(path: string, body: unknown) =>
  rawFetch<T>(path, { method: "POST", body: JSON.stringify(body) });

export const authApi = {
  register: (data: { name: string; username: string; email: string; password: string; confirmPassword: string; acceptTerms: boolean }) =>
    post<{ user: User }>("/auth/register", data),
  login: (data: { email: string; password: string }) => post<{ user: User }>("/auth/login", data),
  logout: () => post<void>("/auth/logout", {}),
  me: () => apiFetch<{ user: User }>("/auth/me"),
  forgotPassword: (email: string) => post<{ message: string }>("/auth/forgot-password", { email }),
  verifyResetToken: (token: string) =>
    post<{ valid: true; expiresAt: string }>("/auth/reset-password/verify", { token }),
  resetPassword: (data: { token: string; password: string; confirmPassword: string }) =>
    post<{ message: string }>("/auth/reset-password", data),
  verifyEmail: (token: string) => post<{ message: string }>("/auth/verify-email", { token }),
  resendVerification: () =>
    apiFetch<{ alreadyVerified: boolean }>("/auth/resend-verification", { method: "POST", body: "{}" }),
};

// ---------------------------------------------------------------------------
// Types métier
// ---------------------------------------------------------------------------

export type MediaType = "movie" | "tv";
export type PublicUser = { id: string; name: string; username: string; avatarUrl: string | null };

export type MediaSummary = {
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  rating?: number | null;
  genres?: string[];
};

export type MediaDetails = MediaSummary & {
  originalTitle: string;
  backdropPath: string | null;
  overview: string;
  genres: string[];
  runtime: number | null;
  seasons: number | null;
  episodes: number | null;
  releaseDate: string | null;
  status: string | null;
  trailerKey: string | null;
  directors: string[];
  cast: { name: string; character: string; profilePath: string | null }[];
};

export type MediaSocial = {
  watched: boolean;
  myReview: { rating: number; comment: string | null } | null;
  reviews: { id: string; user: PublicUser; rating: number; comment: string | null; updatedAt: string }[];
  reviewStats: { count: number; average: number | null };
  recommendedBy: PublicUser[];
  lists: { id: string; name: string; contains: boolean }[];
  groups: { id: string; name: string; proposalId: string | null }[];
};

export type Paged<T> = { page: number; totalPages: number; results: T[] };
export type Genre = { id: number; name: string; types: MediaType[] };

export type GroupSummary = {
  id: string;
  name: string;
  photoUrl: string | null;
  role: "OWNER" | "MEMBER";
  memberCount: number;
  members: PublicUser[];
  toWatchCount: number;
};

export type GroupDetails = {
  id: string;
  name: string;
  photoUrl: string | null;
  role: "OWNER" | "MEMBER";
  inviteCode: string;
  createdAt: string;
  members: (PublicUser & { role: "OWNER" | "MEMBER" })[];
  proposalCount: number;
};

export type Proposal = {
  id: string;
  groupId: string;
  status: "TO_WATCH" | "WATCHED";
  media: MediaSummary;
  proposedBy: PublicUser;
  likes: number;
  liked: boolean;
  /** Premières personnes qui ont liké (pour les avatars). */
  likers: PublicUser[];
  createdAt: string;
  watchedAt: string | null;
};

export type ProposalsPage = { proposals: Proposal[]; nextOffset: number | null };

export type ListSummary = {
  id: string;
  name: string;
  isPublic: boolean;
  isOwner: boolean;
  owner: PublicUser;
  itemCount: number;
  followerCount: number;
  preview: MediaSummary[];
  createdAt: string;
};

export type ListDetails = ListSummary & {
  following: boolean;
  items: { id: string; addedAt: string; media: MediaSummary }[];
};

export type Notification = {
  id: string;
  type: "PROPOSAL" | "VOTE" | "MEMBER_JOINED" | "REVIEW" | "LIST_FOLLOW";
  read: boolean;
  createdAt: string;
  actor: PublicUser;
  group: { id: string; name: string } | null;
  list: { id: string; name: string } | null;
  media: MediaSummary | null;
};

export type NotificationsPage = { notifications: Notification[]; nextCursor: string | null };

export type Stats = { lists: number; moviesWatched: number; showsWatched: number; reviews: number };
export type Activity = { watchedAt: string; media: MediaSummary };
export type Profile = {
  id: string;
  name: string;
  username: string;
  email: string;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: string;
  passwordExpiresAt: string;
};

// ---------------------------------------------------------------------------
// Appels API
// ---------------------------------------------------------------------------

const send = <T>(method: string, path: string, body?: unknown) =>
  apiFetch<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

const qs = (params: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),

  catalog: {
    trendingPath: (type: "all" | MediaType = "all") => `/catalog/trending${qs({ type })}`,
    searchPath: (q: string, type: "all" | MediaType = "all", page = 1) => `/catalog/search${qs({ q, type, page })}`,
    discoverPath: (type: MediaType, genre: number, page = 1) => `/catalog/discover${qs({ type, genre, page })}`,
    genresPath: "/catalog/genres",
    detailsPath: (type: MediaType, id: number) => `/catalog/${type}/${id}`,
    search: (q: string, type: "all" | MediaType = "all") =>
      apiFetch<Paged<MediaSummary>>(`/catalog/search${qs({ q, type })}`),
    setWatched: (type: MediaType, id: number, watched: boolean) =>
      send<{ watched: boolean }>("PUT", `/catalog/${type}/${id}/watched`, { watched }),
    review: (type: MediaType, id: number, rating: number, comment: string) =>
      send<{ review: { rating: number; comment: string | null } }>("PUT", `/catalog/${type}/${id}/review`, { rating, comment }),
    deleteReview: (type: MediaType, id: number) => send<void>("DELETE", `/catalog/${type}/${id}/review`),
  },

  groups: {
    create: (name: string) => send<{ group: { id: string; name: string } }>("POST", "/groups", { name }),
    join: (code: string) =>
      send<{ group: { id: string; name: string }; alreadyMember: boolean }>("POST", "/groups/join", { code }),
    rename: (id: string, name: string) => send<{ group: { id: string; name: string } }>("PATCH", `/groups/${id}`, { name }),
    regenerateCode: (id: string) => send<{ inviteCode: string }>("POST", `/groups/${id}/invite-code`),
    leave: (id: string) => send<void>("POST", `/groups/${id}/leave`),
    remove: (id: string) => send<void>("DELETE", `/groups/${id}`),
    removeMember: (id: string, userId: string) => send<void>("DELETE", `/groups/${id}/members/${userId}`),
    propose: (id: string, mediaType: MediaType, tmdbId: number) =>
      send<{ proposal: Proposal }>("POST", `/groups/${id}/proposals`, { mediaType, tmdbId }),
    like: (id: string, proposalId: string, liked: boolean) =>
      send<{ proposal: Proposal }>("PUT", `/groups/${id}/proposals/${proposalId}/like`, { liked }),
    setStatus: (id: string, proposalId: string, status: "TO_WATCH" | "WATCHED") =>
      send<{ proposal: Proposal }>("PATCH", `/groups/${id}/proposals/${proposalId}`, { status }),
    deleteProposal: (id: string, proposalId: string) => send<void>("DELETE", `/groups/${id}/proposals/${proposalId}`),
    uploadPhoto: (id: string, image: string) => send<{ photoUrl: string }>("PUT", `/groups/${id}/photo`, { image }),
    deletePhoto: (id: string) => send<void>("DELETE", `/groups/${id}/photo`),
  },

  lists: {
    create: (name: string, isPublic = false) => send<{ list: ListSummary }>("POST", "/lists", { name, isPublic }),
    update: (id: string, data: { name?: string; isPublic?: boolean }) =>
      send<{ list: ListSummary }>("PATCH", `/lists/${id}`, data),
    remove: (id: string) => send<void>("DELETE", `/lists/${id}`),
    addItem: (id: string, mediaType: MediaType, tmdbId: number) =>
      send<unknown>("POST", `/lists/${id}/items`, { mediaType, tmdbId }),
    removeItem: (id: string, itemId: string) => send<void>("DELETE", `/lists/${id}/items/${itemId}`),
    removeMedia: (id: string, mediaType: MediaType, tmdbId: number) =>
      send<void>("DELETE", `/lists/${id}/media/${mediaType}/${tmdbId}`),
    follow: (id: string) => send<void>("POST", `/lists/${id}/follow`),
    unfollow: (id: string) => send<void>("DELETE", `/lists/${id}/follow`),
  },

  me: {
    updateProfile: (data: { name?: string; username?: string; bio?: string }) =>
      send<{ profile: Profile }>("PATCH", "/me/profile", data),
    uploadAvatar: (image: string) => send<{ avatarUrl: string }>("PUT", "/me/avatar", { image }),
    deleteAvatar: () => send<void>("DELETE", "/me/avatar"),
    exportData: () => apiFetch<Record<string, unknown>>("/me/export"),
    deleteAccount: (password: string) => send<void>("DELETE", "/me", { password }),
    markNotificationsRead: () => send<void>("POST", "/me/notifications/read"),
    changePassword: (data: { currentPassword: string; password: string; confirmPassword: string }) =>
      send<{ user: User }>("POST", "/auth/change-password", data),
  },
};
