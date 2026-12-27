"use server";

import { and, count, eq, like, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { bookings, contentPages, redirects, services } from "@/db/schema";
import { assertPermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { runAction, type ActionResult } from "@/lib/action-result";
import { audit, diffObjects, getSettings, getSiteText, saveSettings, saveSiteText } from "@/lib/server/common";
import { SITE_TEXT_MAX, mergeSiteText, siteTextOverrides } from "@/lib/site-text";
import { getContentPageById, getServiceById, recordAutoRedirect } from "@/lib/server/cms";
import { deleteImageIfUnused, registerMediaAsset } from "@/lib/server/media";
import { uploadImage } from "@/lib/server/storage";
import { slugify } from "@/lib/format";
import { copyName, copySlugBase, formObject, idSchema, uniqueSlug } from "@/components/admin/catalog/schemas";
import {
  CONTENT_STATUSES,
  CORE_SITE_PAGES,
  RESERVED_LANDING_SLUGS,
  contentPageSchema,
  contentPublicPath,
  linesToArray,
  redirectSchema,
  seoSettingsSchema,
  servicePublicPath,
  serviceSchema,
} from "@/lib/cms";

function fail(error: string, fieldErrors?: Record<string, string[]>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

function revalidateServices(slugs: string[] = []) {
  revalidatePath("/admin/services");
  revalidatePath("/services");
  revalidatePath("/book");
  revalidatePath("/");
  for (const s of slugs) revalidatePath(servicePublicPath(s));
}

function revalidateContent(kind: "blog" | "destination" | "landing" | "site_page", slugs: string[] = []) {
  revalidatePath("/admin/content");
  revalidatePath("/");
  if (kind === "blog") revalidatePath("/blog");
  if (kind === "destination") revalidatePath("/destinations");
  for (const s of slugs) revalidatePath(contentPublicPath(kind, s));
}

// ======================================================================
// Services (Transfer, Car Hire, etc.)
// ======================================================================

type SavedService = { id: number; imageUrl?: string | null };

export async function saveServiceAction(_prev: ActionResult<SavedService>, fd: FormData): Promise<ActionResult<SavedService>> {
  let createdId: number | null = null;
  const result = await runAction<SavedService>(async () => {
    const user = await assertPermission("services:edit");
    const d = serviceSchema.parse(formObject(fd));
    const slug = d.slug || slugify(d.name);
    if (!slug) return fail("Enter a service name with letters or numbers.", { slug: ["Slug is required."] });

    const before = d.id ? await getServiceById(d.id) : null;
    if (d.id && !before) return fail("Service not found.");

    const [clash] = await db
      .select({ id: services.id, name: services.name })
      .from(services)
      .where(and(eq(services.slug, slug), before ? ne(services.id, before.id) : undefined))
      .limit(1);
    if (clash) return fail(`The slug "${slug}" is already used by "${clash.name}".`, { slug: ["Slug already in use."] });

    let imageUrl = before?.imageUrl ?? null;
    const selectedImageUrl = String(fd.get("selectedImageUrl") ?? "").trim();
    const file = fd.get("image");
    if (file instanceof File && file.size > 0) {
      imageUrl = await uploadImage(file, "services");
      await registerMediaAsset({
        url: imageUrl,
        filename: file.name,
        alt: d.imageAlt || d.name,
        folder: "services",
        mimeType: file.type,
        sizeBytes: file.size,
        uploadedBy: user.id,
      });
    } else if (d.removeImage || (fd.has("selectedImageUrl") && !selectedImageUrl)) {
      // The editor sends an empty selection when the image was removed.
      imageUrl = null;
    } else if (selectedImageUrl && ((selectedImageUrl.startsWith("/") && !selectedImageUrl.startsWith("//")) || /^https:\/\/\S+$/i.test(selectedImageUrl))) {
      imageUrl = selectedImageUrl;
    }

    const values = {
      slug,
      name: d.name,
      heading: d.heading,
      shortDescription: d.shortDescription,
      description: d.description,
      priceAmount: d.priceAmount,
      currency: d.currency,
      priceUnit: d.priceUnit,
      vehicleOptions: linesToArray(d.vehicleOptionsText, 30, 120),
      highlights: linesToArray(d.highlightsText, 30, 240),
      imageUrl,
      imageAlt: d.imageAlt,
      metaTitle: d.metaTitle,
      metaDescription: d.metaDescription,
      status: d.status,
      featured: d.featured,
      sort: d.sort,
    };

    let id: number;
    if (before) {
      id = before.id;
      await db.update(services).set(values).where(eq(services.id, id));
      if (before.slug !== slug) {
        await recordAutoRedirect(servicePublicPath(before.slug), servicePublicPath(slug), `Service "${d.name}" slug updated`);
        revalidatePath("/admin/seo");
      }
      if (before.imageUrl && before.imageUrl !== imageUrl) await deleteImageIfUnused(before.imageUrl).catch(() => {});
      await audit(user.id, "service.update", "service", id, diffObjects(before as unknown as Record<string, unknown>, values));
    } else {
      const [ins] = await db.insert(services).values(values).returning({ id: services.id });
      id = ins.id;
      createdId = id;
      await audit(user.id, "service.create", "service", id, { name: d.name, slug, priceAmount: d.priceAmount });
    }

    revalidateServices([slug, ...(before && before.slug !== slug ? [before.slug] : [])]);
    return { ok: true, message: before ? "Service saved." : "Service created.", data: { id, imageUrl } };
  });

  if (result.ok && createdId) redirect(`/admin/services/${createdId}?created=1`);
  return result;
}

export async function deleteServiceAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const redirectTo = String(fd.get("redirectTo") ?? "");
  let deleted = false;
  const res = await runAction(async () => {
    const user = await assertPermission("services:edit");
    const { id } = idSchema.parse(formObject(fd));
    const svc = await getServiceById(id);
    if (!svc) return fail("Service not found.");

    const [{ n }] = await db.select({ n: count() }).from(bookings).where(eq(bookings.serviceId, id));
    if (n > 0) {
      await db.update(services).set({ status: "archived" }).where(eq(services.id, id));
      await audit(user.id, "service.archive", "service", id, { name: svc.name, bookings: n });
      revalidateServices([svc.slug]);
      return { ok: true, message: `"${svc.name}" has ${n} booking(s), so it was archived instead of deleted.` };
    }

    await db.delete(services).where(eq(services.id, id));
    if (svc.imageUrl) await deleteImageIfUnused(svc.imageUrl).catch(() => {});
    await audit(user.id, "service.delete", "service", id, { name: svc.name, slug: svc.slug });
    revalidateServices([svc.slug]);
    deleted = true;
    return { ok: true, message: `"${svc.name}" deleted.` };
  });
  if (deleted && redirectTo.startsWith("/admin/services") && !redirectTo.startsWith("//")) redirect(redirectTo);
  return res;
}

// ======================================================================
// Content Pages (Blog, Destinations, Landing Pages, Core Site Pages)
// ======================================================================

type SavedContent = { id: number; status?: (typeof CONTENT_STATUSES)[number]; imageUrl?: string | null };

export async function saveContentPageAction(_prev: ActionResult<SavedContent>, fd: FormData): Promise<ActionResult<SavedContent>> {
  let createdId: number | null = null;
  const result = await runAction<SavedContent>(async () => {
    const user = await assertPermission("content:edit");
    const d = contentPageSchema.parse(formObject(fd));
    const intent = z.enum(["draft", "save", "publish"]).catch("save").parse(fd.get("intent"));
    if (intent === "draft") d.status = "draft";
    if (intent === "publish") d.status = "published";
    const slug = d.slug || slugify(d.title);
    if (!slug) return fail("Enter a title with letters or numbers.", { slug: ["Slug is required."] });

    if (d.kind === "landing" && RESERVED_LANDING_SLUGS.has(slug)) {
      return fail(`"${slug}" is reserved for a built-in route. Choose a different URL slug.`, { slug: ["Reserved slug."] });
    }
    if (d.kind === "site_page" && !CORE_SITE_PAGES.some((p) => p.slug === slug)) {
      return fail("Select one of the core website pages.", { slug: ["Invalid core page."] });
    }

    const before = d.id ? await getContentPageById(d.id) : null;
    if (d.id && !before) return fail("Content page not found.");

    const statusChanged = (before?.status ?? "draft") !== d.status;
    if (statusChanged && d.status === "published" && !can(user.role, "content:publish")) {
      return fail("Your role does not have permission to publish content.");
    }

    const [clash] = await db
      .select({ id: contentPages.id, title: contentPages.title })
      .from(contentPages)
      .where(and(eq(contentPages.kind, d.kind), eq(contentPages.slug, slug), before ? ne(contentPages.id, before.id) : undefined))
      .limit(1);
    if (clash) return fail(`The slug "${slug}" is already used by "${clash.title}".`, { slug: ["Slug already in use."] });

    let heroImageUrl = before?.heroImageUrl ?? null;
    const selectedHeroImageUrl = String(fd.get("selectedHeroImageUrl") ?? "").trim();
    const file = fd.get("heroImage");
    if (file instanceof File && file.size > 0) {
      heroImageUrl = await uploadImage(file, "content");
      await registerMediaAsset({
        url: heroImageUrl,
        filename: file.name,
        alt: d.heroImageAlt || d.title,
        folder: "content",
        mimeType: file.type,
        sizeBytes: file.size,
        uploadedBy: user.id,
      });
    } else if (d.removeImage || (fd.has("selectedHeroImageUrl") && !selectedHeroImageUrl)) {
      // The editor sends an empty selection when the image was removed.
      heroImageUrl = null;
    } else if (selectedHeroImageUrl && ((selectedHeroImageUrl.startsWith("/") && !selectedHeroImageUrl.startsWith("//")) || /^https:\/\/\S+$/i.test(selectedHeroImageUrl))) {
      heroImageUrl = selectedHeroImageUrl;
    }

    const becamePublished = d.status === "published" && before?.status !== "published";
    const values = {
      kind: d.kind,
      slug,
      title: d.title,
      heading: d.heading,
      excerpt: d.excerpt,
      body: d.body,
      heroImageUrl,
      heroImageAlt: d.heroImageAlt,
      metaTitle: d.metaTitle,
      metaDescription: d.metaDescription,
      ogImageUrl: d.ogImageUrl,
      authorName: d.authorName,
      destinationMatch: d.destinationMatch,
      status: d.status,
      sort: d.sort,
      ...(becamePublished ? { publishedAt: new Date() } : {}),
    };

    let id: number;
    if (before) {
      id = before.id;
      await db.update(contentPages).set(values).where(eq(contentPages.id, id));
      if ((before.slug !== slug || before.kind !== d.kind) && before.kind !== "site_page") {
        await recordAutoRedirect(
          contentPublicPath(before.kind, before.slug),
          contentPublicPath(d.kind, slug),
          `Content "${d.title}" URL updated`,
        );
        revalidatePath("/admin/seo");
      }
      if (before.heroImageUrl && before.heroImageUrl !== heroImageUrl) await deleteImageIfUnused(before.heroImageUrl).catch(() => {});
      await audit(user.id, "content.update", "content_page", id, diffObjects(before as unknown as Record<string, unknown>, values));
    } else {
      const [ins] = await db
        .insert(contentPages)
        .values({ ...values, publishedAt: d.status === "published" ? new Date() : null })
        .returning({ id: contentPages.id });
      id = ins.id;
      createdId = id;
      await audit(user.id, "content.create", "content_page", id, { kind: d.kind, title: d.title, slug, status: d.status });
    }

    revalidateContent(d.kind, [slug, ...(before && before.slug !== slug ? [before.slug] : [])]);
    if (before && before.kind !== d.kind) revalidateContent(before.kind, [before.slug]);
    revalidatePath(`/admin/content/${id}`);
    return {
      ok: true,
      message: d.status === "published" ? "Saved and published." : "Saved.",
      data: { id, status: d.status, imageUrl: heroImageUrl },
    };
  });

  if (result.ok && createdId) redirect(`/admin/content/${createdId}?created=1`);
  return result;
}

export async function deleteContentPageAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const redirectTo = String(fd.get("redirectTo") ?? "");
  let deleted = false;
  const res = await runAction(async () => {
    const user = await assertPermission("content:delete");
    const { id } = idSchema.parse(formObject(fd));
    const page = await getContentPageById(id);
    if (!page) return fail("Content page not found.");

    await db.delete(contentPages).where(eq(contentPages.id, id));
    if (page.heroImageUrl) await deleteImageIfUnused(page.heroImageUrl).catch(() => {});
    await audit(user.id, "content.delete", "content_page", id, { kind: page.kind, title: page.title, slug: page.slug });
    revalidateContent(page.kind, [page.slug]);
    deleted = true;
    return { ok: true, message: `"${page.title}" deleted.` };
  });
  if (deleted && redirectTo.startsWith("/admin/content") && !redirectTo.startsWith("//")) redirect(redirectTo);
  return res;
}

export async function setContentStatusAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("content:edit");
    const v = z.object({ id: z.coerce.number().int().positive(), status: z.enum(CONTENT_STATUSES) }).parse(formObject(fd));
    if (v.status === "published" && !can(user.role, "content:publish")) {
      return fail("Your role does not have permission to publish content.");
    }
    const page = await getContentPageById(v.id);
    if (!page) return fail("Content page not found.");
    if (page.status === v.status) return { ok: true, message: "No change." };
    await db
      .update(contentPages)
      .set({ status: v.status, ...(v.status === "published" && !page.publishedAt ? { publishedAt: new Date() } : {}) })
      .where(eq(contentPages.id, v.id));
    await audit(user.id, "content.status", "content_page", v.id, { title: page.title, status: [page.status, v.status] });
    revalidateContent(page.kind, [page.slug]);
    revalidatePath(`/admin/content/${v.id}`);
    return { ok: true, message: `"${page.title}" is now ${v.status}.` };
  });
}

export async function duplicateContentPageAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  let newId: number | null = null;
  const res = await runAction(async () => {
    const user = await assertPermission("content:edit");
    const { id } = idSchema.parse(formObject(fd));
    const src = await getContentPageById(id);
    if (!src) return fail("Content page not found.");
    if (src.kind === "site_page") return fail("Core website pages cannot be duplicated.");

    const base = copySlugBase(src.slug);
    const taken = await db
      .select({ slug: contentPages.slug })
      .from(contentPages)
      .where(and(eq(contentPages.kind, src.kind), like(contentPages.slug, `${base}%`)));
    const slug = uniqueSlug(base, taken.map((t) => t.slug));
    const title = copyName(src.title);

    const [ins] = await db
      .insert(contentPages)
      .values({
        kind: src.kind,
        slug,
        title,
        heading: src.heading,
        excerpt: src.excerpt,
        body: src.body,
        heroImageUrl: src.heroImageUrl,
        heroImageAlt: src.heroImageAlt,
        metaTitle: src.metaTitle,
        metaDescription: src.metaDescription,
        ogImageUrl: src.ogImageUrl,
        authorName: src.authorName,
        destinationMatch: src.destinationMatch,
        status: "draft",
        publishedAt: null,
        sort: src.sort,
      })
      .returning({ id: contentPages.id });
    newId = ins.id;
    await audit(user.id, "content.duplicate", "content_page", ins.id, { from: src.id, title, slug });
    revalidateContent(src.kind);
    return { ok: true, message: `Duplicated "${src.title}" as a draft.` };
  });
  if (res.ok && newId) redirect(`/admin/content/${newId}?created=1`);
  return res;
}

/** Upload an inline body image for blog posts, destination pages, or landing pages. */
export async function uploadContentImageAction(fd: FormData): Promise<ActionResult<{ url: string; alt: string }>> {
  return runAction<{ url: string; alt: string }>(async () => {
    const user = await assertPermission("content:edit");
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return fail("Choose an image to upload.");
    const alt = z.string().trim().max(255).catch("").parse(fd.get("alt") ?? "");
    const url = await uploadImage(file, "content");
    const finalAlt = alt || file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
    await registerMediaAsset({
      url,
      filename: file.name,
      alt: finalAlt,
      folder: "content",
      mimeType: file.type,
      sizeBytes: file.size,
      uploadedBy: user.id,
    });
    revalidatePath("/admin/media");
    return { ok: true, message: "Image uploaded and inserted.", data: { url, alt: finalAlt } };
  });
}

// ======================================================================
// Page text (fixed wording on core pages)
// ======================================================================

export async function saveSiteTextAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    // Saving goes live immediately, so this needs publish rights.
    const user = await assertPermission("content:publish");
    const overrides = siteTextOverrides((key) => fd.get(key));
    if (Object.values(overrides).some((v) => v.length > SITE_TEXT_MAX)) {
      return fail(`Each text must be ${SITE_TEXT_MAX} characters or fewer.`);
    }
    const diff = diffObjects(await getSiteText(), mergeSiteText(overrides));
    if (Object.keys(diff).length === 0) return { ok: true, message: "No changes." };
    await saveSiteText(overrides);
    await audit(user.id, "content.page_text", "settings", "site_text", diff);
    revalidatePath("/", "layout");
    return { ok: true, message: "Page text saved. It is live now." };
  });
}

// ======================================================================
// URL Redirects
// ======================================================================

export async function saveRedirectAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("redirects:edit");
    const d = redirectSchema.parse(formObject(fd));

    const [clash] = await db
      .select({ id: redirects.id })
      .from(redirects)
      .where(and(eq(redirects.fromPath, d.fromPath), d.id ? ne(redirects.id, d.id) : undefined))
      .limit(1);
    if (clash) return fail(`A redirect from "${d.fromPath}" already exists.`, { fromPath: ["Already exists."] });

    const values = {
      fromPath: d.fromPath,
      toPath: d.toPath,
      statusCode: d.statusCode,
      active: d.active,
      note: d.note,
    };

    if (d.id) {
      const [before] = await db.select().from(redirects).where(eq(redirects.id, d.id)).limit(1);
      if (!before) return fail("Redirect not found.");
      await db.update(redirects).set(values).where(eq(redirects.id, d.id));
      await audit(user.id, "redirect.update", "redirect", d.id, diffObjects(before as unknown as Record<string, unknown>, values));
    } else {
      const [ins] = await db.insert(redirects).values(values).returning({ id: redirects.id });
      await audit(user.id, "redirect.create", "redirect", ins.id, values);
    }

    revalidatePath("/admin/seo");
    return { ok: true, message: d.id ? "Redirect updated." : "Redirect created." };
  });
}

export async function deleteRedirectAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("redirects:edit");
    const { id } = idSchema.parse(formObject(fd));
    const [before] = await db.select().from(redirects).where(eq(redirects.id, id)).limit(1);
    if (!before) return fail("Redirect not found.");
    await db.delete(redirects).where(eq(redirects.id, id));
    await audit(user.id, "redirect.delete", "redirect", id, { fromPath: before.fromPath, toPath: before.toPath });
    revalidatePath("/admin/seo");
    return { ok: true, message: `Redirect for "${before.fromPath}" removed.` };
  });
}

// ======================================================================
// Google Search Console / SEO Settings
// ======================================================================

export async function saveSeoSettingsAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("seo:settings");
    const d = seoSettingsSchema.parse(formObject(fd));
    const before = await getSettings();
    if (before.googleSiteVerification === d.googleSiteVerification) {
      return { ok: true, message: "No changes." };
    }
    await saveSettings({ googleSiteVerification: d.googleSiteVerification });
    await audit(user.id, "settings.seo_update", "settings", "site", {
      googleSiteVerification: [before.googleSiteVerification, d.googleSiteVerification],
    });
    revalidatePath("/", "layout");
    revalidatePath("/admin/seo");
    revalidatePath("/admin/settings");
    return {
      ok: true,
      message: d.googleSiteVerification
        ? "Google Search Console verification meta tag saved."
        : "Google Search Console verification token cleared.",
    };
  });
}
