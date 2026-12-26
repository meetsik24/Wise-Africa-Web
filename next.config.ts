import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
