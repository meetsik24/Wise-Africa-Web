import "server-only";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { permanentRedirect, redirect } from "next/navigation";
import { db } from "@/db";
import {
  categories,
  contentPages,
  packages,
  redirects,
  services,
  type ContentKind,
  type ContentPage,
  type RedirectRule,
  type Service,
} from "@/db/schema";
import { CORE_SITE_PAGES, contentPublicPath, normalizePath, servicePublicPath } from "@/lib/cms";

// ---------- Services ----------

export async function listPublicServices(): Promise<Service[]> {
  return db
    .select()
    .from(services)
    .where(eq(services.status, "published"))
    .orderBy(asc(services.sort), asc(services.name));
}

export async function getPublicServiceBySlug(slug: string): Promise<Service | null> {
  const [row] = await db
    .select()
    .from(services)
    .where(and(eq(services.slug, slug), eq(services.status, "published")))
    .limit(1);
  return row ?? null;
}

export async function listAllServices(): Promise<Service[]> {
  return db.select().from(services).orderBy(asc(services.sort), asc(services.name));
}

export async function getServiceById(id: number): Promise<Service | null> {
  const [row] = await db.select().from(services).where(eq(services.id, id)).limit(1);
  return row ?? null;
}

// ---------- Content Pages (Blog, Destinations, Landing, Core Site Pages) ----------

export async function listPublicContentPages(kind?: ContentKind): Promise<ContentPage[]> {
  return db
    .select()
    .from(contentPages)
    .where(and(eq(contentPages.status, "published"), kind ? eq(contentPages.kind, kind) : undefined))
    .orderBy(asc(contentPages.sort), desc(contentPages.publishedAt), desc(contentPages.createdAt));
}

export async function getPublicContentPage(kind: ContentKind, slug: string): Promise<ContentPage | null> {
  const [row] = await db
    .select()
    .from(contentPages)
    .where(and(eq(contentPages.kind, kind), eq(contentPages.slug, slug), eq(contentPages.status, "published")))
    .limit(1);
  return row ?? null;
}

/** Core site page override (only returns published overrides; never throws if table isn't migrated yet during build). */
export async function getSitePageOverride(slug: string): Promise<ContentPage | null> {
  try {
    return await getPublicContentPage("site_page", slug);
  } catch {
    return null;
  }
}

export async function listAllContentPages(kind?: ContentKind): Promise<ContentPage[]> {
  return db
    .select()
    .from(contentPages)
    .where(kind ? eq(contentPages.kind, kind) : undefined)
    .orderBy(asc(contentPages.kind), asc(contentPages.sort), desc(contentPages.updatedAt));
}

export async function getContentPageById(id: number): Promise<ContentPage | null> {
  const [row] = await db.select().from(contentPages).where(eq(contentPages.id, id)).limit(1);
  return row ?? null;
}

// ---------- Redirects ----------

export async function listAllRedirects(): Promise<RedirectRule[]> {
  return db.select().from(redirects).orderBy(desc(redirects.updatedAt), asc(redirects.fromPath));
}

export async function findActiveRedirect(rawPath: string): Promise<RedirectRule | null> {
  const fromPath = normalizePath(rawPath);
  if (!fromPath || fromPath === "/") return null;
  const [row] = await db
    .select()
    .from(redirects)
    .where(and(eq(redirects.fromPath, fromPath), eq(redirects.active, true)))
    .limit(1);
  return row ?? null;
}

/** Call before notFound() on dynamic public routes so changed slugs transparently redirect. */
export async function redirectIfFound(rawPath: string): Promise<void> {
  const rule = await findActiveRedirect(rawPath);
  if (!rule) return;
  if (rule.statusCode === 302) redirect(rule.toPath);
  permanentRedirect(rule.toPath);
}

/**
 * Automatically record a 301 redirect when an entity's URL slug changes.
 * Also updates any existing redirect chains pointing to `oldPath` and removes a reverse loop if `newPath` was redirected previously.
 */
export async function recordAutoRedirect(oldPathRaw: string, newPathRaw: string, note?: string): Promise<void> {
  const oldPath = normalizePath(oldPathRaw);
  const newPath = normalizePath(newPathRaw);
  if (!oldPath || !newPath || oldPath === newPath) return;

  await db.transaction(async (tx) => {
    // Avoid a redirect loop if someone changes slug back to an older URL
    await tx.delete(redirects).where(eq(redirects.fromPath, newPath));
    // Collapse redirect chains: anything that used to point at oldPath now points directly to newPath
    await tx
      .update(redirects)
      .set({ toPath: newPath, updatedAt: new Date() })
      .where(and(eq(redirects.toPath, oldPath), ne(redirects.fromPath, newPath)));
    // Upsert the oldPath -> newPath rule
    await tx
      .insert(redirects)
      .values({
        fromPath: oldPath,
        toPath: newPath,
        statusCode: 301,
        active: true,
        note: note ?? "Auto-created on URL slug change",
      })
      .onConflictDoUpdate({
        target: redirects.fromPath,
        set: {
          toPath: newPath,
          statusCode: 301,
          active: true,
          note: note ?? "Auto-created on URL slug change",
          updatedAt: new Date(),
        },
      });
  });
}

// ---------- Internal link targets for Admin CMS picker ----------

export type InternalLinkTarget = {
  group: string;
  label: string;
  path: string;
};

export async function listInternalLinkTargets(): Promise<InternalLinkTarget[]> {
  const [pkgs, cats, svcs, pages] = await Promise.all([
    db
      .select({ name: packages.name, slug: packages.slug, kind: packages.kind })
      .from(packages)
      .where(eq(packages.status, "published"))
      .orderBy(asc(packages.kind), asc(packages.name)),
    db
      .select({ name: categories.name, slug: categories.slug, kind: categories.kind })
      .from(categories)
      .orderBy(asc(categories.kind), asc(categories.sort), asc(categories.name)),
    db
      .select({ name: services.name, slug: services.slug })
      .from(services)
      .where(eq(services.status, "published"))
      .orderBy(asc(services.sort), asc(services.name)),
    db
      .select({ title: contentPages.title, slug: contentPages.slug, kind: contentPages.kind })
      .from(contentPages)
      .where(and(eq(contentPages.status, "published"), ne(contentPages.kind, "site_page")))
      .orderBy(asc(contentPages.kind), asc(contentPages.title)),
  ]);

  const targets: InternalLinkTarget[] = CORE_SITE_PAGES.map((p) => ({
    group: "Core Pages",
    label: p.label,
    path: p.path,
  }));

  for (const s of svcs) {
    targets.push({ group: "Services", label: s.name, path: servicePublicPath(s.slug) });
  }
  for (const c of cats) {
    targets.push({
      group: c.kind === "safari" ? "Safari Categories" : "Zanzibar Categories",
      label: c.name,
      path: c.kind === "safari" ? `/safaris/category/${c.slug}` : `/zanzibar-tours/${c.slug}`,
    });
  }
  for (const p of pkgs) {
    targets.push({
      group: p.kind === "safari" ? "Tanzania Safaris" : "Zanzibar Tours",
      label: p.name,
      path: p.kind === "safari" ? `/safaris/${p.slug}` : `/tours/${p.slug}`,
    });
  }
  for (const page of pages) {
    targets.push({
      group:
        page.kind === "blog" ? "Blog Posts" : page.kind === "destination" ? "Destinations" : "Landing Pages",
      label: page.title,
      path: contentPublicPath(page.kind, page.slug),
    });
  }

  return targets;
}
