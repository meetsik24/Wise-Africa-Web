import "server-only";
import { cache } from "react";
import { getPublicPackageBySlug, listCategories, listPublicPackages, type FullPackage } from "@/lib/server/catalog";
import { getSettings } from "@/lib/server/common";

/** Request-scoped caches so generateMetadata and the page share one DB round-trip. */
export const getPackageCached = cache((slug: string) => getPublicPackageBySlug(slug));
export const listPackagesCached = cache((kind: "safari" | "zanzibar_tour") => listPublicPackages(kind));
export const listCategoriesCached = cache((kind: "safari" | "zanzibar_tour") => listCategories(kind));
export const getSettingsCached = cache(() => getSettings());

/** Up to `limit` other packages of the same kind, preferring ones that share a category. */
export async function relatedPackages(pkg: FullPackage, limit = 3): Promise<FullPackage[]> {
  const all = await listPackagesCached(pkg.kind);
  const catIds = new Set(pkg.categories.map((c) => c.id));
  return all
    .filter((p) => p.id !== pkg.id)
    .map((p) => ({ p, score: p.categories.filter((c) => catIds.has(c.id)).length + (p.status === "published" ? 0.5 : 0) + (p.featured ? 0.25 : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}

/** Group packages under categories in category sort order (a package may appear in several categories). */
export function groupByCategory<C extends { id: number }>(categories: C[], pkgs: FullPackage[]) {
  return categories.map((c) => ({ category: c, packages: pkgs.filter((p) => p.categories.some((pc) => pc.id === c.id)) }));
}
