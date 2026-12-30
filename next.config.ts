import type { NextConfig } from "next";

/** One public address for search engines; other production hosts redirect to it. */
const CANONICAL_ORIGIN = "https://www.wiseafricatravel.com";
const ALTERNATE_HOSTS = ["wiseafricatravel.com", "wiseafrica.vercel.app"];

const SECURITY_HEADERS = [
  // Other sites may not put our pages in a frame.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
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
