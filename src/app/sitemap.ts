import type { MetadataRoute } from "next";
import { listCategories, listPublicPackages } from "@/lib/server/catalog";
import { absoluteUrl } from "@/components/site/site-utils";

// Catalogue changes in the admin should show up without a rebuild.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [packages, categories] = await Promise.all([listPublicPackages(), listCategories()]);
  const now = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/zanzibar-tours"), lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: absoluteUrl("/safaris"), lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: absoluteUrl("/book"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/about"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/contact"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteUrl("/terms"), changeFrequency: "yearly", priority: 0.3 },
  ];

  const categoryPages: MetadataRoute.Sitemap = categories.map((c) => ({
    url: absoluteUrl(c.kind === "safari" ? `/safaris/category/${c.slug}` : `/zanzibar-tours/${c.slug}`),
    lastModified: c.updatedAt,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  const packagePages: MetadataRoute.Sitemap = packages.map((p) => ({
    url: absoluteUrl(p.kind === "safari" ? `/safaris/${p.slug}` : `/tours/${p.slug}`),
    lastModified: p.updatedAt,
    changeFrequency: "weekly",
    priority: p.status === "published" ? 0.8 : 0.4,
    ...(p.primaryImage ? { images: [absoluteUrl(p.primaryImage)] } : {}),
  }));

  return [...staticPages, ...categoryPages, ...packagePages];
}
