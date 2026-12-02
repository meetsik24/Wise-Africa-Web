import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/components/site/site-utils";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/pay", "/book/confirmation"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
