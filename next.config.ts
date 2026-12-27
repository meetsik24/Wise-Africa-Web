import type { NextConfig } from "next";

/** One public address for search engines; other production hosts redirect to it. */
const CANONICAL_ORIGIN = "https://www.wiseafricatravel.com";
const ALTERNATE_HOSTS = ["wiseafricatravel.com", "wiseafrica.vercel.app"];

const nextConfig: NextConfig = {
  async redirects() {
    return ALTERNATE_HOSTS.map((host) => ({
      // /api is excluded: payment webhooks and cron calls may not follow redirects.
      source: "/:path((?!api(?:/|$)).*)",
      has: [{ type: "host" as const, value: host.replaceAll(".", "\\.") }],
      destination: `${CANONICAL_ORIGIN}/:path`,
      permanent: true,
    }));
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "wisetravelafrica.com" },
    ],
  },
  // The booking PDF route reads the logo from disk.
  outputFileTracingIncludes: {
    "/admin/bookings/[id]/pdf": ["./public/brand/logo-mark.png"],
  },
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
  },
};

export default nextConfig;
