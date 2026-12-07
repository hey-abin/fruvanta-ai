import type { NextConfig } from "next";

// The browser talks to /api/* on the same origin; Next forwards it to the Flask backend.
// This keeps the session cookie first-party (no CORS) in dev and in production.
const fromEnv = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");
if (!fromEnv && process.env.VERCEL) {
  // Without this the site builds fine but every /api call goes to 127.0.0.1 and fails.
  throw new Error("BACKEND_URL is not set. In Vercel: Settings → Environment Variables → BACKEND_URL = https://<your-api>.onrender.com, then redeploy.");
}
const BACKEND_URL = fromEnv || "http://127.0.0.1:5001";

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
