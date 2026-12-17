import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// En dev, l'API est sur une autre origine (http://localhost:4000) ; sur Vercel elle est relayée
// sous /api, donc couverte par 'self'.
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const apiOrigin = /^https?:\/\//.test(apiUrl) ? new URL(apiUrl).origin : "";

// CSP sans nonce (voir node_modules/next/dist/docs/app/guides/content-security-policy.md) :
// garde le rendu statique. 'unsafe-inline' reste nécessaire pour les scripts de Next, mais la
// politique interdit tout script, image, iframe ou connexion venant d'un domaine non listé.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Affiches TMDB : servies par l'optimiseur d'images de Next (/_next/image), donc 'self'.
  `img-src 'self' blob: data: ${apiOrigin}`,
  "font-src 'self'",
  // SSE des notifications + appels API ; ws: pour le rechargement à chaud en dev.
  `connect-src 'self' ${apiOrigin}${isDev ? " ws:" : ""}`,
  // Bandes-annonces (mode « sans cookies » de YouTube).
  "frame-src https://www.youtube-nocookie.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
]
  .map((d) => d.trim())
  .join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // Le lien de réinitialisation contient un token : il ne doit jamais fuiter via le Referer.
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Serveur autonome pour l'image Docker (voir Dockerfile).
  output: "standalone",
  images: {
    remotePatterns: [new URL("https://image.tmdb.org/t/p/**")],
  },
  // Sur Vercel, l'API est relayée sous /api : une seule origine pour le navigateur, donc cookies
  // « first-party » même sans nom de domaine. Dans ce cas : NEXT_PUBLIC_API_URL="/api" et
  // API_PROXY_TARGET = URL de l'API (ex. https://shareflix-api.vercel.app).
  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/$/, "");
    return target ? [{ source: "/api/:path*", destination: `${target}/:path*` }] : [];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
