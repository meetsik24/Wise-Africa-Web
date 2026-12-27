import "server-only";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  categories,
  packageCategories,
  packageImages,
  packageItems,
  packagePriceOptions,
  packages,
  type Package,
  type PriceOption,
} from "@/db/schema";

export type FullPackage = Package & {
  priceOptions: PriceOption[];
  inclusions: string[];
  exclusions: string[];
  images: { id: number; url: string; alt: string | null; isPrimary: boolean; sort: number }[];
  categories: { id: number; slug: string; name: string; kind: "safari" | "zanzibar_tour" }[];
  primaryImage: string | null;
  primaryImageAlt: string | null;
};

async function hydrate(rows: Package[]): Promise<FullPackage[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [opts, items, imgs, cats] = await Promise.all([
    db.select().from(packagePriceOptions).where(inArray(packagePriceOptions.packageId, ids)).orderBy(asc(packagePriceOptions.sort), asc(packagePriceOptions.id)),
    db.select().from(packageItems).where(inArray(packageItems.packageId, ids)).orderBy(asc(packageItems.sort), asc(packageItems.id)),
    db.select().from(packageImages).where(inArray(packageImages.packageId, ids)).orderBy(asc(packageImages.sort), asc(packageImages.id)),
    db
      .select({ packageId: packageCategories.packageId, id: categories.id, slug: categories.slug, name: categories.name, kind: categories.kind })
      .from(packageCategories)
      .innerJoin(categories, eq(categories.id, packageCategories.categoryId))
      .where(inArray(packageCategories.packageId, ids))
      .orderBy(asc(categories.sort)),
  ]);
  return rows.map((p) => {
    const images = imgs.filter((i) => i.packageId === p.id).map(({ id, url, alt, isPrimary, sort }) => ({ id, url, alt, isPrimary, sort }));
    const primary = images.find((i) => i.isPrimary) ?? images[0];
    return {
      ...p,
      priceOptions: opts.filter((o) => o.packageId === p.id),
      inclusions: items.filter((i) => i.packageId === p.id && i.kind === "inclusion").map((i) => i.text),
      exclusions: items.filter((i) => i.packageId === p.id && i.kind === "exclusion").map((i) => i.text),
      images,
      categories: cats.filter((c) => c.packageId === p.id).map(({ id, slug, name, kind }) => ({ id, slug, name, kind })),
      primaryImage: primary?.url ?? null,
      primaryImageAlt: primary?.alt ?? null,
    };
  });
}

/** Public listing: published + unavailable (unavailable shown without booking). Never drafts/archived. */
export async function listPublicPackages(kind?: "safari" | "zanzibar_tour"): Promise<FullPackage[]> {
  const rows = await db
    .select()
    .from(packages)
    .where(and(inArray(packages.status, ["published", "unavailable"]), kind ? eq(packages.kind, kind) : undefined))
    .orderBy(asc(packages.sort), asc(packages.name));
  return hydrate(rows);
}

export async function getPublicPackageBySlug(slug: string): Promise<FullPackage | null> {
  const [row] = await db
    .select()
    .from(packages)
    .where(and(eq(packages.slug, slug), inArray(packages.status, ["published", "unavailable"])))
    .limit(1);
  return row ? (await hydrate([row]))[0] : null;
}

/** Admin / preview: any status. Callers MUST check permissions first. */
export async function getPackageById(id: number): Promise<FullPackage | null> {
  const [row] = await db.select().from(packages).where(eq(packages.id, id)).limit(1);
  return row ? (await hydrate([row]))[0] : null;
}

export async function listCategories(kind?: "safari" | "zanzibar_tour") {
  return db
    .select()
    .from(categories)
    .where(kind ? eq(categories.kind, kind) : undefined)
    .orderBy(asc(categories.kind), asc(categories.sort), asc(categories.name));
}

export async function listNonArchivedPackageNames() {
  return db
    .select({ id: packages.id, name: packages.name, kind: packages.kind })
    .from(packages)
    .where(ne(packages.status, "archived"))
    .orderBy(asc(packages.name));
}
