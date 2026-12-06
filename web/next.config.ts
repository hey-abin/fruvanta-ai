import type { NextConfig } from "next";

// The browser talks to /api/* on the same origin; Next forwards it to the Flask backend.
// This keeps the session cookie first-party (no CORS) in dev and in production.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:5001";

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
