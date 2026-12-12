import type { NextConfig } from "next";

/**
 * The browser talks to `/api/v1/**` on its own origin; Next proxies those
 * requests to the Spring Boot backend. Keeping the API same-origin means the
 * session cookies stay first-party and no CORS setup is needed in the browser.
 */
const apiProxyTarget = process.env.API_PROXY_TARGET ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  // Cache Components and Partial Prefetching are the documented Next 16 pair;
  // keep them explicit until the next major enables both by default.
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
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiProxyTarget}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
