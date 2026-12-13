import type { NextConfig } from "next";

// The backend (the eeghack server) holds the leads, the research and each pitch's progress.
const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8790";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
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
