import type { MetadataRoute } from "next";
import { listCategories, listPublicPackages } from "@/lib/server/catalog";
import { listPublicContentPages, listPublicServices } from "@/lib/server/cms";
import { contentPublicPath, servicePublicPath } from "@/lib/cms";
import { absoluteUrl } from "@/components/site/site-utils";

// Catalogue and CMS changes in the admin should show up without a rebuild.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [packages, categories, services, pages] = await Promise.all([
    listPublicPackages(),
    listCategories(),
    listPublicServices(),
    listPublicContentPages(),
  ]);
  const now = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/zanzibar-tours"), lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: absoluteUrl("/safaris"), lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: absoluteUrl("/services"), lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: absoluteUrl("/destinations"), lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/blog"), lastModified: now, changeFrequency: "weekly", priority: 0.75 },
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

  const servicePages: MetadataRoute.Sitemap = services.map((s) => ({
    url: absoluteUrl(servicePublicPath(s.slug)),
    lastModified: s.updatedAt,
    changeFrequency: "weekly",
    priority: 0.8,
    ...(s.imageUrl ? { images: [absoluteUrl(s.imageUrl)] } : {}),
  }));

  const cmsPages: MetadataRoute.Sitemap = pages
    .filter((p) => p.kind !== "site_page")
    .map((p) => ({
      url: absoluteUrl(contentPublicPath(p.kind, p.slug)),
      lastModified: p.updatedAt,
      changeFrequency: p.kind === "blog" ? "monthly" : "weekly",
      priority: p.kind === "destination" ? 0.8 : 0.7,
      ...(p.heroImageUrl ? { images: [absoluteUrl(p.heroImageUrl)] } : {}),
    }));

  return [...staticPages, ...categoryPages, ...packagePages, ...servicePages, ...cmsPages];
}
