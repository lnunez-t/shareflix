/** Nom du cookie indicateur posé par l'API (voir backend/src/config.ts). */
export const SESSION_HINT_COOKIE = "sf_session";

/** Écrans réservés aux personnes connectées. */
export const PROTECTED_PREFIXES = ["/home", "/search", "/movie", "/groups", "/lists", "/notifications", "/profile", "/users"];
/** Écrans réservés aux visiteurs : une personne connectée part sur la home. */
export const GUEST_ONLY_PATHS = ["/", "/login", "/register"];

export function isProtectedPath(pathname: string) {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Destination après connexion : uniquement un chemin interne (pas de redirection ouverte). */
export function safeNext(value: string | null | undefined, fallback = "/home") {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  try {
    const url = new URL(value, "http://x");
    return url.origin === "http://x" && isProtectedPath(url.pathname) ? url.pathname + url.search : fallback;
  } catch {
    return fallback;
  }
}

/** Efface l'indicateur s'il est périmé (session révoquée), pour que le proxy ne boucle pas. */
export function clearSessionHint() {
  document.cookie = `${SESSION_HINT_COOKIE}=; Max-Age=0; Path=/`;
}
