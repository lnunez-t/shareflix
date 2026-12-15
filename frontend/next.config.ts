import type { NextConfig } from "next";

const securityHeaders = [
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
