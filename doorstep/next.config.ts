import type { NextConfig } from "next";

// The backend (the eeghack server) holds pilot state, research, menus and payment.
const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8790";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/pilot/:id", destination: `${BACKEND}/api/doorstep/pilot/:id` },
      { source: "/backend/:path*", destination: `${BACKEND}/api/:path*` },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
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
