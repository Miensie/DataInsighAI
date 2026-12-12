import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

const config: NextConfig = {
  // Docker uniquement : définir NEXT_OUTPUT=standalone. Inutile (et incompatible) avec Cloudflare.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Le navigateur ne parle qu'à Next.js (même origine) : cookies httpOnly sans CORS.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};
export default config;
