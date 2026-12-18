import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

const config: NextConfig = {
  // Docker uniquement : définir NEXT_OUTPUT=standalone. Inutile (et incompatible) avec Cloudflare.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // En-têtes de sécurité des pages (l'API, sous /api, envoie déjà les siens)
  async headers() {
    return [{
      source: "/:path((?!api/).*)",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
      ],
    }];
  },
  // Le navigateur ne parle qu'à Next.js (même origine) : cookies httpOnly sans CORS.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};
export default config;
