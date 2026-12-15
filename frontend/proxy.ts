import { NextResponse, type NextRequest } from "next/server";
import { GUEST_ONLY_PATHS, isProtectedPath, SESSION_HINT_COOKIE } from "@/lib/session";

/**
 * Redirige avant tout affichage selon l'indicateur de session posé par l'API.
 * Ce n'est qu'un confort (pas de flash de page) : l'API reste seule juge de l'authentification,
 * et le client corrige si l'indicateur est périmé.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = request.cookies.get(SESSION_HINT_COOKIE)?.value === "1";

  if (!signedIn && isProtectedPath(pathname)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (signedIn && GUEST_ONLY_PATHS.includes(pathname)) {
    return NextResponse.redirect(new URL("/home", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/register", "/home/:path*", "/search/:path*", "/movie/:path*", "/groups/:path*", "/lists/:path*", "/notifications/:path*", "/profile/:path*", "/users/:path*"],
};
