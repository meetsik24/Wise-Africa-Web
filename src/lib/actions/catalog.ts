"use server";

import { and, asc, count, eq, inArray, like, ne, notInArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import {
  bookings,
  categories,
  groupDiscounts,
  mediaAssets,
  packageCategories,
  packageImages,
  packageItems,
  packagePriceOptions,
  packages,
} from "@/db/schema";
import { assertPermission, type CurrentUser } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action-result";
import { audit, diffObjects } from "@/lib/server/common";
import { getPackageById, type FullPackage } from "@/lib/server/catalog";
import { recordAutoRedirect } from "@/lib/server/cms";
import { countMediaReferences, registerMediaAsset } from "@/lib/server/media";
import { deleteImage, uploadImage } from "@/lib/server/storage";
import { slugify } from "@/lib/format";
import { can } from "@/lib/permissions";
import {
  STATUS_LABEL,
  categorySchema,
  copyName,
  copySlugBase,
  diffPriceOptions,
  formObject,
  groupDiscountSchema,
  hasPriceChanges,
  idSchema,
  imageAltSchema,
  imageMetaSchema,
  imageMoveSchema,
  parsePackageForm,
  quickPriceSchema,
  statusChangeSchema,
  statusCheck,
  uniqueSlug,
  type PackageData,
  type PackageStatusValue,
} from "@/components/admin/catalog/schemas";

// ---------------------------------------------------------------------------
// helpers (not exported: only async actions may be exported from a "use server" file)
// ---------------------------------------------------------------------------

function publicPathFor(kind: string, slug: string) {
  return kind === "safari" ? `/safaris/${slug}` : `/tours/${slug}`;
}

/** Revalidate admin + public pages affected by a catalog change. */
function revalidateCatalog(pkgs: { id?: number | null; kind: string; slug: string }[] = []) {
  revalidatePath("/admin/packages");
  revalidatePath("/admin/categories");
  revalidatePath("/");
  revalidatePath("/zanzibar-tours");
  revalidatePath("/safaris");
  for (const p of pkgs) {
    revalidatePath(publicPathFor(p.kind, p.slug));
    if (p.id) {
      revalidatePath(`/admin/packages/${p.id}`);
      revalidatePath(`/admin/preview/${p.id}`);
    }
  }
}

function fail(error: string, fieldErrors?: Record<string, string[]>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

function requireStatusPermission(user: CurrentUser, from: PackageStatusValue, to: PackageStatusValue) {
  if (from === to) return;
  if (!can(user.role, "packages:publish")) {
    throw new Error("You do not have permission to change the package status (publish / unpublish / archive).");
  }
}

/** Image URLs are shared by duplicated packages / categories / Media Library: only remove the file when nothing references it. */
async function deleteImageIfUnused(url: string) {
  const refs = await countMediaReferences(url);
  const [{ m }] = await db.select({ m: count() }).from(mediaAssets).where(eq(mediaAssets.url, url));
  if (refs === 0 && m === 0) await deleteImage(url);
}

function packageRow(d: PackageData) {
  return {
    kind: d.kind,
    name: d.name,
    slug: d.slug,
    destination: d.destination,
    circuit: d.circuit,
    durationDays: d.durationDays,
    durationNights: d.durationNights,
    durationLabel: d.durationLabel,
    departurePoint: d.departurePoint,
    transport: d.transport,
    transportIncluded: d.transportIncluded,
    accommodation: d.accommodation,
    pickup: d.pickup,
    shortDescription: d.shortDescription,
    description: d.description,
    highlights: d.highlights,
    itinerary: d.itinerary,
    whatToBring: d.whatToBring,
    bestTime: d.bestTime,
    status: d.status,
    featured: d.featured,
    sort: d.sort,
    internalNotes: d.internalNotes,
    confirmationNotes: d.confirmationNotes,
    heading: d.heading,
    metaTitle: d.metaTitle,
    metaDescription: d.metaDescription,
    ogImageUrl: d.ogImageUrl,
    currentWebsitePriceUsd: d.currentWebsitePriceUsd,
    suggestedMinUsd: d.suggestedMinUsd,
    suggestedMaxUsd: d.suggestedMaxUsd,
  };
}

function rowFromFull(p: FullPackage) {
  const {
    kind, name, slug, destination, circuit, durationDays, durationNights, durationLabel, departurePoint, transport,
    transportIncluded, accommodation, pickup, shortDescription, description, highlights, itinerary, whatToBring,
    bestTime, status, featured, sort, internalNotes, confirmationNotes, heading, metaTitle, metaDescription,
    ogImageUrl, currentWebsitePriceUsd, suggestedMinUsd, suggestedMaxUsd,
  } = p;
  return {
    kind, name, slug, destination, circuit, durationDays, durationNights, durationLabel, departurePoint, transport,
    transportIncluded, accommodation, pickup, shortDescription, description, highlights, itinerary, whatToBring,
    bestTime, status, featured, sort, internalNotes, confirmationNotes, heading, metaTitle, metaDescription,
    ogImageUrl, currentWebsitePriceUsd, suggestedMinUsd, suggestedMaxUsd,
  };
}

function optionValues(o: PackageData["priceOptions"][number], sortIndex: number) {
  return {
    bookingType: o.bookingType,
    label: o.label,
    priceAmount: o.priceAmount,
    currency: o.currency,
    priceBasis: o.priceBasis,
    isFromPrice: o.isFromPrice,
    minimumGuests: o.minimumGuests,
    maximumGuests: o.maximumGuests,
    validFrom: o.validFrom,
    validTo: o.validTo,
    notes: o.notes,
    active: o.active,
    sort: sortIndex,
  };
}

// ---------------------------------------------------------------------------
// Package create / update
// ---------------------------------------------------------------------------

export async function savePackage(_prev: ActionResult<{ id: number }>, fd: FormData): Promise<ActionResult<{ id: number }>> {
  let createdId: number | null = null;
  const result = await runAction<{ id: number }>(async () => {
    const user = await assertPermission("packages:edit");
    const rawSlug = (() => {
      try {
        return String((JSON.parse(String(fd.get("payload") ?? "{}")) as { slug?: unknown }).slug ?? "").trim();
      } catch {
        return "";
      }
    })();
    const { data, id } = parsePackageForm(fd);

    const existing = id ? await getPackageById(id) : null;
    if (id && !existing) return fail("This package no longer exists.");

    requireStatusPermission(user, existing?.status ?? "draft", data.status);

    // Categories: must exist and match the package kind.
    if (data.categoryIds.length) {
      const cats = await db
        .select({ id: categories.id, kind: categories.kind })
        .from(categories)
        .where(inArray(categories.id, data.categoryIds));
      if (cats.length !== new Set(data.categoryIds).size || cats.some((c) => c.kind !== data.kind))
        return fail("Choose categories that belong to this package type.", { categoryIds: ["Invalid category selection."] });
    }

    // Price option ids sent by the client must belong to THIS package.
    const ownIds = new Set((existing?.priceOptions ?? []).map((o) => o.id));
    for (const o of data.priceOptions) {
      if (o.id && !ownIds.has(o.id)) return fail("A price option does not belong to this package. Reload the page and try again.");
    }

    // Publish rules (brief s.8) — enforced server-side.
    const check = statusCheck(data.status, data);
    if (!check.ok) {
      return fail(`Cannot set status to ${STATUS_LABEL[data.status]}: ${check.errors.join(" ")}`, { publish: check.errors });
    }

    // Slug: unique across all packages. Auto-generated slugs are made unique; typed slugs must be free.
    const [clash] = await db
      .select({ id: packages.id, name: packages.name })
      .from(packages)
      .where(and(eq(packages.slug, data.slug), id ? ne(packages.id, id) : undefined))
      .limit(1);
    if (clash) {
      if (rawSlug) return fail(`The slug "${data.slug}" is already used by "${clash.name}".`, { slug: ["Slug already in use."] });
      const taken = await db.select({ slug: packages.slug }).from(packages).where(like(packages.slug, `${data.slug}%`));
      data.slug = uniqueSlug(data.slug, taken.map((t) => t.slug));
    }

    const row = packageRow(data);
    const becamePublished = data.status === "published" && existing?.status !== "published";

    const pkgId = await db.transaction(async (tx) => {
      let pid: number;
      if (existing) {
        pid = existing.id;
        await tx
          .update(packages)
          .set({ ...row, ...(becamePublished ? { publishedAt: new Date() } : {}) })
          .where(eq(packages.id, pid));
      } else {
        const [ins] = await tx
          .insert(packages)
          .values({ ...row, publishedAt: data.status === "published" ? new Date() : null })
          .returning({ id: packages.id });
        pid = ins.id;
      }

      // Items: inclusion / exclusion lists (no external references → replace).
      await tx.delete(packageItems).where(eq(packageItems.packageId, pid));
      const items = [
        ...data.inclusions.map((text, i) => ({ packageId: pid, kind: "inclusion" as const, text, sort: i })),
        ...data.exclusions.map((text, i) => ({ packageId: pid, kind: "exclusion" as const, text, sort: i })),
      ];
      if (items.length) await tx.insert(packageItems).values(items);

      // Categories.
      await tx.delete(packageCategories).where(eq(packageCategories.packageId, pid));
      if (data.categoryIds.length)
        await tx
          .insert(packageCategories)
          .values([...new Set(data.categoryIds)].map((categoryId) => ({ packageId: pid, categoryId })));

      // Price options: update kept rows in place (ids stay stable for bookings), insert new, delete removed.
      const keep = data.priceOptions.map((o) => o.id).filter((x): x is number => !!x);
      await tx
        .delete(packagePriceOptions)
        .where(
          and(
            eq(packagePriceOptions.packageId, pid),
            keep.length ? notInArray(packagePriceOptions.id, keep) : undefined,
          ),
        );
      for (const [i, o] of data.priceOptions.entries()) {
        if (o.id) {
          await tx
            .update(packagePriceOptions)
            .set(optionValues(o, i))
            .where(and(eq(packagePriceOptions.id, o.id), eq(packagePriceOptions.packageId, pid)));
        } else {
          await tx.insert(packagePriceOptions).values({ packageId: pid, ...optionValues(o, i) });
        }
      }
      return pid;
    });

    // Audit (field diff + per-option price diff old→new).
    const priceDiff = diffPriceOptions(existing?.priceOptions ?? [], data.priceOptions);
    if (existing) {
      const fieldDiff = diffObjects(rowFromFull(existing) as Record<string, unknown>, row as Record<string, unknown>);
      const listDiff = diffObjects(
        { inclusions: existing.inclusions, exclusions: existing.exclusions, categoryIds: existing.categories.map((c) => c.id).sort((a, b) => a - b) },
        { inclusions: data.inclusions, exclusions: data.exclusions, categoryIds: [...new Set(data.categoryIds)].sort((a, b) => a - b) },
      );
      await audit(user.id, "package.update", "package", pkgId, {
        name: data.name,
        fields: { ...fieldDiff, ...listDiff },
        ...(hasPriceChanges(priceDiff) ? { prices: priceDiff } : {}),
      });
      if (hasPriceChanges(priceDiff)) await audit(user.id, "package.price_change", "package", pkgId, { name: data.name, ...priceDiff });
      if (existing.status !== data.status)
        await audit(user.id, "package.status", "package", pkgId, { name: data.name, status: [existing.status, data.status] });
    } else {
      await audit(user.id, "package.create", "package", pkgId, {
        name: data.name,
        slug: data.slug,
        kind: data.kind,
        status: data.status,
        prices: priceDiff.added,
      });
    }

    if (existing && (existing.slug !== data.slug || existing.kind !== data.kind)) {
      await recordAutoRedirect(
        publicPathFor(existing.kind, existing.slug),
        publicPathFor(data.kind, data.slug),
        `Package "${data.name}" URL updated`,
      );
      revalidatePath("/admin/seo");
    }

    revalidateCatalog([
      { id: pkgId, kind: data.kind, slug: data.slug },
      ...(existing && (existing.slug !== data.slug || existing.kind !== data.kind) ? [{ kind: existing.kind, slug: existing.slug }] : []),
    ]);

    if (!existing) createdId = pkgId;
    return {
      ok: true,
      message:
        data.status === "published"
          ? "Saved and published."
          : `Saved as ${STATUS_LABEL[data.status]}.`,
      data: { id: pkgId },
    };
  });
  if (result.ok && createdId) redirect(`/admin/packages/${createdId}?created=1`);
  return result;
}

// ---------------------------------------------------------------------------
// Quick actions from the list
// ---------------------------------------------------------------------------

export async function setPackageStatus(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { id, status } = statusChangeSchema.parse(formObject(fd));
    const user = await assertPermission("packages:publish");
    const pkg = await getPackageById(id);
    if (!pkg) return fail("Package not found.");
    if (pkg.status === status) return { ok: true, message: "No change." };
    const check = statusCheck(status, pkg);
    if (!check.ok) return fail(`Cannot set "${pkg.name}" to ${STATUS_LABEL[status]}: ${check.errors.join(" ")}`, { publish: check.errors });
    await db
      .update(packages)
      .set({ status, ...(status === "published" ? { publishedAt: new Date() } : {}) })
      .where(eq(packages.id, id));
    await audit(user.id, "package.status", "package", id, { name: pkg.name, status: [pkg.status, status] });
    revalidateCatalog([pkg]);
    return { ok: true, message: `"${pkg.name}" is now ${STATUS_LABEL[status]}.` };
  });
}

/** Change one price option amount (empty = Price on Request). Only touches that option of that package. */
export async function updatePriceOption(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { packageId, optionId, priceAmount } = quickPriceSchema.parse(formObject(fd));
    const user = await assertPermission("packages:edit");
    const pkg = await getPackageById(packageId);
    if (!pkg) return fail("Package not found.");
    const option = pkg.priceOptions.find((o) => o.id === optionId);
    if (!option) return fail("That price option does not belong to this package.");
    const oldAmount = option.priceAmount;
    if ((oldAmount ?? null) === (priceAmount ?? null)) return { ok: true, message: "No change." };

    if (pkg.status === "published") {
      const next = pkg.priceOptions.map((o) => (o.id === optionId ? { ...o, priceAmount } : o));
      const check = statusCheck("published", { ...pkg, priceOptions: next });
      if (!check.ok)
        return fail(`This change would leave a published package without a valid price: ${check.errors.join(" ")} Unpublish it first or add another price.`);
    }
    await db
      .update(packagePriceOptions)
      .set({ priceAmount })
      .where(and(eq(packagePriceOptions.id, optionId), eq(packagePriceOptions.packageId, packageId)));
    await audit(user.id, "package.price_change", "package", packageId, {
      name: pkg.name,
      changed: [
        {
          optionId,
          bookingType: option.bookingType,
          label: option.label,
          changes: { priceAmount: [oldAmount, priceAmount] },
        },
      ],
    });
    revalidateCatalog([pkg]);
    return { ok: true, message: `Price updated for "${pkg.name}".` };
  });
}

export async function duplicatePackage(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  let newId: number | null = null;
  const res = await runAction(async () => {
    const { id } = idSchema.parse(formObject(fd));
    const user = await assertPermission("packages:edit");
    const src = await getPackageById(id);
    if (!src) return fail("Package not found.");
    const base = copySlugBase(src.slug);
    const taken = await db.select({ slug: packages.slug }).from(packages).where(like(packages.slug, `${base}%`));
    const slug = uniqueSlug(base, taken.map((t) => t.slug));
    const name = copyName(src.name);

    newId = await db.transaction(async (tx) => {
      const [ins] = await tx
        .insert(packages)
        .values({ ...rowFromFull(src), name, slug, status: "draft", featured: false, publishedAt: null })
        .returning({ id: packages.id });
      const pid = ins.id;
      const items = [
        ...src.inclusions.map((text, i) => ({ packageId: pid, kind: "inclusion" as const, text, sort: i })),
        ...src.exclusions.map((text, i) => ({ packageId: pid, kind: "exclusion" as const, text, sort: i })),
      ];
      if (items.length) await tx.insert(packageItems).values(items);
      if (src.categories.length)
        await tx.insert(packageCategories).values(src.categories.map((c) => ({ packageId: pid, categoryId: c.id })));
      if (src.priceOptions.length)
        await tx.insert(packagePriceOptions).values(
          src.priceOptions.map((o) => ({
            packageId: pid,
            bookingType: o.bookingType,
            label: o.label,
            priceAmount: o.priceAmount,
            currency: o.currency,
            priceBasis: o.priceBasis,
            isFromPrice: o.isFromPrice,
            minimumGuests: o.minimumGuests,
            maximumGuests: o.maximumGuests,
            validFrom: o.validFrom,
            validTo: o.validTo,
            notes: o.notes,
            active: o.active,
            sort: o.sort,
          })),
        );
      if (src.images.length)
        await tx
          .insert(packageImages)
          .values(src.images.map((im) => ({ packageId: pid, url: im.url, alt: im.alt, sort: im.sort, isPrimary: im.isPrimary })));
      return pid;
    });
    await audit(user.id, "package.duplicate", "package", newId, { from: { id: src.id, name: src.name }, name, slug });
    revalidateCatalog();
    return { ok: true, message: `Created "${name}" as a draft.` };
  });
  if (res.ok && newId) redirect(`/admin/packages/${newId}?duplicated=1`);
  return res;
}

export async function archivePackage(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const next = new FormData();
  next.set("id", String(fd.get("id") ?? ""));
  next.set("status", "archived");
  return setPackageStatus(_prev, next);
}

/** Hard delete only when no booking references the package; otherwise archive and explain. */
export async function deletePackage(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  // Optional: where to go after a hard delete (used from the edit page, which would otherwise 404).
  const redirectTo = String(fd.get("redirectTo") ?? "");
  let deleted = false;
  const res = await runAction(async () => {
    const { id } = idSchema.parse(formObject(fd));
    const user = await assertPermission("packages:delete");
    const pkg = await getPackageById(id);
    if (!pkg) return fail("Package not found.");
    const [{ n }] = await db.select({ n: count() }).from(bookings).where(eq(bookings.packageId, id));
    if (n > 0) {
      if (pkg.status !== "archived") {
        await db.update(packages).set({ status: "archived" }).where(eq(packages.id, id));
        await audit(user.id, "package.status", "package", id, {
          name: pkg.name,
          status: [pkg.status, "archived"],
          reason: `Delete requested but ${n} booking(s) reference this package.`,
        });
      }
      revalidateCatalog([pkg]);
      return {
        ok: true,
        message: `"${pkg.name}" has ${n} booking${n === 1 ? "" : "s"}, so it was archived instead of deleted (booking history is kept).`,
      };
    }
    await db.delete(packages).where(eq(packages.id, id));
    for (const im of pkg.images) await deleteImageIfUnused(im.url);
    await audit(user.id, "package.delete", "package", id, {
      name: pkg.name,
      slug: pkg.slug,
      kind: pkg.kind,
      status: pkg.status,
      priceOptions: pkg.priceOptions.map((o) => ({ id: o.id, bookingType: o.bookingType, label: o.label, priceAmount: o.priceAmount, currency: o.currency, priceBasis: o.priceBasis })),
    });
    revalidateCatalog([pkg]);
    deleted = true;
    return { ok: true, message: `"${pkg.name}" was deleted.` };
  });
  if (deleted && redirectTo.startsWith("/admin/packages") && !redirectTo.startsWith("//")) redirect(redirectTo);
  return res;
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

const MAX_FILES_PER_UPLOAD = 12;

async function loadImage(packageId: number, imageId: number) {
  const [img] = await db
    .select()
    .from(packageImages)
    .where(and(eq(packageImages.id, imageId), eq(packageImages.packageId, packageId)))
    .limit(1);
  return img ?? null;
}

async function packageRef(packageId: number) {
  const [p] = await db
    .select({ id: packages.id, kind: packages.kind, slug: packages.slug, name: packages.name })
    .from(packages)
    .where(eq(packages.id, packageId))
    .limit(1);
  return p ?? null;
}

/** Keep exactly one primary image when the package has images. */
async function ensurePrimary(packageId: number) {
  const imgs = await db
    .select({ id: packageImages.id, isPrimary: packageImages.isPrimary })
    .from(packageImages)
    .where(eq(packageImages.packageId, packageId))
    .orderBy(asc(packageImages.sort), asc(packageImages.id));
  if (imgs.length && !imgs.some((i) => i.isPrimary))
    await db.update(packageImages).set({ isPrimary: true }).where(eq(packageImages.id, imgs[0].id));
}

export async function uploadPackageImages(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("packages:edit");
    const packageId = z.coerce.number().int().positive().parse(fd.get("packageId"));
    const alt = z.string().trim().max(255).catch("").parse(fd.get("alt") ?? "");
    const makePrimary = fd.get("primary") === "on";
    const pkg = await packageRef(packageId);
    if (!pkg) return fail("Package not found.");
    const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return fail("Choose at least one image.");
    if (files.length > MAX_FILES_PER_UPLOAD) return fail(`Upload at most ${MAX_FILES_PER_UPLOAD} images at a time.`);

    const urls: string[] = [];
    try {
      for (const f of files) {
        const url = await uploadImage(f, "packages");
        urls.push(url);
        await registerMediaAsset({
          url,
          filename: f.name,
          alt: alt || pkg.name,
          folder: "packages",
          mimeType: f.type,
          sizeBytes: f.size,
          uploadedBy: user.id,
        });
      }
    } catch (e) {
      for (const u of urls) await deleteImage(u);
      throw e;
    }
    const [{ maxSort }] = await db
      .select({ maxSort: sql<number>`coalesce(max(${packageImages.sort}), -1)::int` })
      .from(packageImages)
      .where(eq(packageImages.packageId, packageId));
    const inserted = await db
      .insert(packageImages)
      .values(urls.map((url, i) => ({ packageId, url, alt: alt || pkg.name, sort: maxSort + 1 + i, isPrimary: false })))
      .returning({ id: packageImages.id });
    if (makePrimary) {
      await db.update(packageImages).set({ isPrimary: false }).where(eq(packageImages.packageId, packageId));
      await db.update(packageImages).set({ isPrimary: true }).where(eq(packageImages.id, inserted[0].id));
    }
    await ensurePrimary(packageId);
    await audit(user.id, "package.image_add", "package", packageId, { name: pkg.name, urls });
    revalidateCatalog([pkg]);
    return { ok: true, message: `${urls.length} image${urls.length === 1 ? "" : "s"} uploaded.` };
  });
}

export async function replacePackageImage(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("packages:edit");
    const { packageId, imageId } = imageMetaSchema.parse(formObject(fd));
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return fail("Choose an image.");
    const img = await loadImage(packageId, imageId);
    const pkg = await packageRef(packageId);
    if (!img || !pkg) return fail("Image not found for this package.");
    const url = await uploadImage(file, "packages");
    await registerMediaAsset({
      url,
      filename: file.name,
      alt: img.alt || pkg.name,
      folder: "packages",
      mimeType: file.type,
      sizeBytes: file.size,
      uploadedBy: user.id,
    });
    await db.update(packageImages).set({ url }).where(eq(packageImages.id, imageId));
    await deleteImageIfUnused(img.url);
    await audit(user.id, "package.image_replace", "package", packageId, { name: pkg.name, imageId, url: [img.url, url] });
    revalidateCatalog([pkg]);
    return { ok: true, message: "Image replaced." };
  });
}

export async function deletePackageImage(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("packages:edit");
    const { packageId, imageId } = imageMetaSchema.parse(formObject(fd));
    const img = await loadImage(packageId, imageId);
    const pkg = await packageRef(packageId);
    if (!img || !pkg) return fail("Image not found for this package.");
    await db.delete(packageImages).where(eq(packageImages.id, imageId));
    await deleteImageIfUnused(img.url);
    await ensurePrimary(packageId);
    await audit(user.id, "package.image_delete", "package", packageId, { name: pkg.name, imageId, url: img.url });
    revalidateCatalog([pkg]);
    return { ok: true, message: "Image deleted." };
  });
}

export async function setPrimaryImage(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("packages:edit");
    const { packageId, imageId } = imageMetaSchema.parse(formObject(fd));
    const img = await loadImage(packageId, imageId);
    const pkg = await packageRef(packageId);
    if (!img || !pkg) return fail("Image not found for this package.");
    await db.transaction(async (tx) => {
      await tx.update(packageImages).set({ isPrimary: false }).where(eq(packageImages.packageId, packageId));
      await tx.update(packageImages).set({ isPrimary: true }).where(eq(packageImages.id, imageId));
    });
    await audit(user.id, "package.image_primary", "package", packageId, { name: pkg.name, imageId });
    revalidateCatalog([pkg]);
    return { ok: true, message: "Primary image set." };
  });
}

export async function updateImageAlt(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("packages:edit");
    const { packageId, imageId, alt } = imageAltSchema.parse(formObject(fd));
    const img = await loadImage(packageId, imageId);
    const pkg = await packageRef(packageId);
    if (!img || !pkg) return fail("Image not found for this package.");
    await db.update(packageImages).set({ alt }).where(eq(packageImages.id, imageId));
    await audit(user.id, "package.image_alt", "package", packageId, { imageId, alt: [img.alt, alt] });
    revalidateCatalog([pkg]);
    return { ok: true, message: "Alt text saved." };
  });
}

export async function moveImage(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("packages:edit");
    const { packageId, imageId, direction } = imageMoveSchema.parse(formObject(fd));
    const pkg = await packageRef(packageId);
    if (!pkg) return fail("Package not found.");
    const imgs = await db
      .select({ id: packageImages.id })
      .from(packageImages)
      .where(eq(packageImages.packageId, packageId))
      .orderBy(asc(packageImages.sort), asc(packageImages.id));
    const idx = imgs.findIndex((i) => i.id === imageId);
    if (idx < 0) return fail("Image not found for this package.");
    const swap = direction === "up" ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= imgs.length) return { ok: true };
    [imgs[idx], imgs[swap]] = [imgs[swap], imgs[idx]];
    await db.transaction(async (tx) => {
      for (const [i, im] of imgs.entries()) await tx.update(packageImages).set({ sort: i }).where(eq(packageImages.id, im.id));
    });
    await audit(user.id, "package.image_reorder", "package", packageId, { order: imgs.map((i) => i.id) });
    revalidateCatalog([pkg]);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

function revalidateCategories() {
  revalidatePath("/admin/categories");
  revalidatePath("/admin/packages");
  revalidatePath("/");
  revalidatePath("/zanzibar-tours");
  revalidatePath("/safaris");
}

export async function saveCategory(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("categories:edit");
    const d = categorySchema.parse(formObject(fd));
    const slug = d.slug || slugify(d.name);
    if (!slug) return fail("Enter a name with letters or numbers.", { slug: ["Slug is required."] });

    const [before] = d.id ? await db.select().from(categories).where(eq(categories.id, d.id)).limit(1) : [];
    if (d.id && !before) return fail("Category not found.");

    const [clash] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.kind, d.kind), eq(categories.slug, slug), d.id ? ne(categories.id, d.id) : undefined))
      .limit(1);
    if (clash) return fail(`Another ${d.kind === "safari" ? "safari" : "Zanzibar"} category already uses the slug "${slug}".`, { slug: ["Slug already in use."] });

    if (before && before.kind !== d.kind) {
      const [{ n }] = await db.select({ n: count() }).from(packageCategories).where(eq(packageCategories.categoryId, before.id));
      if (n > 0) return fail(`This category is used by ${n} package(s) of the current type; remove them before changing its type.`);
    }

    let imageUrl = before?.imageUrl ?? null;
    const selectedImageUrl = String(fd.get("selectedImageUrl") ?? "").trim();
    const file = fd.get("image");
    if (file instanceof File && file.size > 0) {
      imageUrl = await uploadImage(file, "categories");
      await registerMediaAsset({
        url: imageUrl,
        filename: file.name,
        alt: d.imageAlt || d.name,
        folder: "categories",
        mimeType: file.type,
        sizeBytes: file.size,
        uploadedBy: user.id,
      });
    } else if (d.removeImage) {
      imageUrl = null;
    } else if (selectedImageUrl && ((selectedImageUrl.startsWith("/") && !selectedImageUrl.startsWith("//")) || /^https:\/\/\S+$/i.test(selectedImageUrl))) {
      imageUrl = selectedImageUrl;
    }

    const values = {
      kind: d.kind,
      name: d.name,
      slug,
      description: d.description,
      imageAlt: d.imageAlt,
      heading: d.heading,
      metaTitle: d.metaTitle,
      metaDescription: d.metaDescription,
      sort: d.sort,
      imageUrl,
    };
    let id = d.id ?? null;
    if (before) await db.update(categories).set(values).where(eq(categories.id, before.id));
    else [{ id }] = await db.insert(categories).values(values).returning({ id: categories.id });

    if (before && (before.slug !== slug || before.kind !== d.kind)) {
      const oldPath = before.kind === "safari" ? `/safaris/category/${before.slug}` : `/zanzibar-tours/${before.slug}`;
      const newPath = d.kind === "safari" ? `/safaris/category/${slug}` : `/zanzibar-tours/${slug}`;
      await recordAutoRedirect(oldPath, newPath, `Category "${d.name}" URL updated`);
      revalidatePath("/admin/seo");
    }

    if (before?.imageUrl && before.imageUrl !== imageUrl) await deleteImageIfUnused(before.imageUrl);
    await audit(
      user.id,
      before ? "category.update" : "category.create",
      "category",
      id,
      before ? diffObjects(before as unknown as Record<string, unknown>, values) : values,
    );
    revalidateCategories();
    return { ok: true, message: before ? "Category saved." : "Category created." };
  });
}

export async function deleteCategory(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("categories:edit");
    const { id } = idSchema.parse(formObject(fd));
    const detach = fd.get("detach") === "on" || fd.get("detach") === "true";
    const [cat] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
    if (!cat) return fail("Category not found.");
    const [{ n }] = await db.select({ n: count() }).from(packageCategories).where(eq(packageCategories.categoryId, id));
    if (n > 0 && !detach)
      return fail(`"${cat.name}" is used by ${n} package(s). Tick "Detach from packages" to confirm; the packages themselves are not deleted.`);
    await db.transaction(async (tx) => {
      await tx.delete(packageCategories).where(eq(packageCategories.categoryId, id));
      await tx.delete(categories).where(eq(categories.id, id));
    });
    if (cat.imageUrl) await deleteImageIfUnused(cat.imageUrl);
    await audit(user.id, "category.delete", "category", id, { name: cat.name, kind: cat.kind, detachedPackages: n });
    revalidateCategories();
    return { ok: true, message: `Category "${cat.name}" deleted${n ? ` and detached from ${n} package(s)` : ""}.` };
  });
}

// ---------------------------------------------------------------------------
// Group discounts (never change listed chart prices)
// ---------------------------------------------------------------------------

export async function saveGroupDiscount(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("packages:edit");
    const d = groupDiscountSchema.parse(formObject(fd));
    if (d.packageId) {
      const p = await packageRef(d.packageId);
      if (!p) return fail("Package not found.", { packageId: ["Unknown package."] });
    }
    const values = {
      name: d.name,
      packageId: d.packageId,
      minGuests: d.minGuests,
      percent: d.discountType === "percent" ? d.value : null,
      amountOff: d.discountType === "amount" ? d.value : null,
      active: d.active,
      notes: d.notes,
    };
    if (d.id) {
      const [before] = await db.select().from(groupDiscounts).where(eq(groupDiscounts.id, d.id)).limit(1);
      if (!before) return fail("Discount not found.");
      await db.update(groupDiscounts).set(values).where(eq(groupDiscounts.id, d.id));
      await audit(user.id, "discount.update", "group_discount", d.id, diffObjects(before as unknown as Record<string, unknown>, values));
    } else {
      const [ins] = await db.insert(groupDiscounts).values(values).returning({ id: groupDiscounts.id });
      await audit(user.id, "discount.create", "group_discount", ins.id, values);
    }
    revalidatePath("/admin/categories");
    return { ok: true, message: "Group discount saved." };
  });
}

export async function deleteGroupDiscount(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("packages:edit");
    const { id } = idSchema.parse(formObject(fd));
    const [before] = await db.select().from(groupDiscounts).where(eq(groupDiscounts.id, id)).limit(1);
    if (!before) return fail("Discount not found.");
    await db.delete(groupDiscounts).where(eq(groupDiscounts.id, id));
    await audit(user.id, "discount.delete", "group_discount", id, { name: before.name });
    revalidatePath("/admin/categories");
    return { ok: true, message: "Group discount deleted." };
  });
}

