import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://localhost:8000";
const DEV = process.env.NODE_ENV !== "production";

// Tout vient du site lui-même ; seule exception : l'envoi des erreurs à Sentry.
// 'unsafe-inline' : Next insère ses données de page dans des balises <script> en ligne.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${DEV ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self'",
  `connect-src 'self' https://*.sentry.io${DEV ? " ws:" : ""}`,
  "frame-src 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(DEV ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const config: NextConfig = {
  // Docker uniquement : définir NEXT_OUTPUT=standalone. Inutile (et incompatible) avec Cloudflare.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Le navigateur ne parle qu'à Next.js (même origine) : cookies httpOnly sans CORS.
  // En-têtes de sécurité des pages (l'API, sous /api, envoie déjà les siens)
  async headers() {
    return [{
      source: "/:path((?!api/).*)",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Content-Security-Policy", value: CSP },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
      ],
    }];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};
export default config;
