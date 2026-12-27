"use server";

import { asc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { mediaAssets, packageImages, packages } from "@/db/schema";
import { assertPermission } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action-result";
import { audit } from "@/lib/server/common";
import { countMediaReferences, getMediaAssetById, registerMediaAsset, syncMediaAlt } from "@/lib/server/media";
import { deleteImage, uploadImage } from "@/lib/server/storage";
import { formObject, idSchema } from "@/components/admin/catalog/schemas";

const MAX_FILES_PER_UPLOAD = 12;

function fail(error: string): ActionResult<never> {
  return { ok: false, error };
}

export async function uploadMediaAssetsAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("media:manage");
    const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return fail("Choose at least one image to upload.");
    if (files.length > MAX_FILES_PER_UPLOAD) return fail(`Upload at most ${MAX_FILES_PER_UPLOAD} images at a time.`);

    const defaultAlt = z.string().trim().max(255).catch("").parse(fd.get("alt") ?? "");
    const folder = z
      .enum(["media", "packages", "content", "services", "categories"])
      .catch("media")
      .parse(fd.get("folder") ?? "media");

    const uploadedUrls: string[] = [];
    try {
      for (const f of files) {
        const url = await uploadImage(f, folder);
        uploadedUrls.push(url);
        const fallbackAlt = f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
        await registerMediaAsset({
          url,
          filename: f.name,
          alt: defaultAlt || fallbackAlt,
          folder,
          mimeType: f.type,
          sizeBytes: f.size,
          uploadedBy: user.id,
        });
      }
    } catch (e) {
      for (const u of uploadedUrls) await deleteImage(u).catch(() => {});
      throw e;
    }

    await audit(user.id, "media.upload", "media_asset", null, { count: uploadedUrls.length, folder, urls: uploadedUrls });
    revalidatePath("/admin/media");
    return { ok: true, message: `${uploadedUrls.length} image${uploadedUrls.length === 1 ? "" : "s"} uploaded to the Media Library.` };
  });
}

export async function updateMediaAssetAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("media:manage");
    const parsed = z
      .object({
        id: z.coerce.number().int().positive(),
        alt: z.string().trim().max(255).optional().default(""),
        caption: z.string().trim().max(300).optional().default(""),
        syncUses: z.string().optional(),
      })
      .parse(formObject(fd));

    const existing = await getMediaAssetById(parsed.id);
    if (!existing) return fail("Media item not found.");

    const alt = parsed.alt || null;
    const caption = parsed.caption || null;
    await db
      .update(mediaAssets)
      .set({ alt, caption, updatedAt: new Date() })
      .where(eq(mediaAssets.id, parsed.id));

    let updated = 0;
    if (alt && (parsed.syncUses === "on" || parsed.syncUses === "true")) {
      updated = await syncMediaAlt(existing, alt);
      if (updated) revalidatePath("/", "layout");
    }

    await audit(user.id, "media.update", "media_asset", parsed.id, { alt: [existing.alt, alt], caption: [existing.caption, caption], updatedUses: updated });
    revalidatePath("/admin/media");
    return {
      ok: true,
      message: updated ? `Image alt text saved and updated in ${updated} place${updated === 1 ? "" : "s"} that use${updated === 1 ? "s" : ""} it.` : "Image alt text saved.",
    };
  });
}

export async function deleteMediaAssetAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("media:manage");
    const { id } = idSchema.parse(formObject(fd));
    const existing = await getMediaAssetById(id);
    if (!existing) return fail("Media item not found.");

    const refs = await countMediaReferences(existing.url);
    await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
    if (refs === 0) {
      await deleteImage(existing.url).catch(() => {});
    }
    await audit(user.id, "media.delete", "media_asset", id, { url: existing.url, keptFileDueToRefs: refs });
    revalidatePath("/admin/media");
    return {
      ok: true,
      message:
        refs > 0
          ? `Removed from Media Library (the image file was kept because ${refs} page/tour still uses it).`
          : "Image deleted from Media Library.",
    };
  });
}

/** Attach an existing Media Library image directly to a tour or safari package. */
export async function attachMediaToPackageAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertPermission("packages:edit");
    const parsed = z
      .object({
        packageId: z.coerce.number().int().positive(),
        url: z.string().trim().min(1).max(1000),
        alt: z.string().trim().max(255).optional().default(""),
        makePrimary: z.string().optional(),
      })
      .parse(formObject(fd));

    const isSafeUrl = (parsed.url.startsWith("/") && !parsed.url.startsWith("//")) || /^https:\/\/\S+$/i.test(parsed.url);
    if (!isSafeUrl) return fail("Invalid image URL.");

    const [pkg] = await db
      .select({ id: packages.id, name: packages.name, kind: packages.kind, slug: packages.slug })
      .from(packages)
      .where(eq(packages.id, parsed.packageId))
      .limit(1);
    if (!pkg) return fail("Package not found.");

    const [{ maxSort }] = await db
      .select({ maxSort: sql<number>`coalesce(max(${packageImages.sort}), -1)::int` })
      .from(packageImages)
      .where(eq(packageImages.packageId, pkg.id));

    const [inserted] = await db
      .insert(packageImages)
      .values({
        packageId: pkg.id,
        url: parsed.url,
        alt: parsed.alt || pkg.name,
        sort: maxSort + 1,
        isPrimary: false,
      })
      .returning({ id: packageImages.id });

    const imgs = await db
      .select({ id: packageImages.id, isPrimary: packageImages.isPrimary })
      .from(packageImages)
      .where(eq(packageImages.packageId, pkg.id))
      .orderBy(asc(packageImages.sort), asc(packageImages.id));

    if (parsed.makePrimary === "on" || parsed.makePrimary === "true" || !imgs.some((i) => i.isPrimary)) {
      await db.update(packageImages).set({ isPrimary: false }).where(eq(packageImages.packageId, pkg.id));
      await db.update(packageImages).set({ isPrimary: true }).where(eq(packageImages.id, inserted.id));
    }

    await audit(user.id, "package.image_attach", "package", pkg.id, { name: pkg.name, url: parsed.url });
    revalidatePath(`/admin/packages/${pkg.id}`);
    revalidatePath(`/admin/preview/${pkg.id}`);
    revalidatePath(pkg.kind === "safari" ? `/safaris/${pkg.slug}` : `/tours/${pkg.slug}`);
    revalidatePath("/zanzibar-tours");
    revalidatePath("/safaris");
    revalidatePath("/");
    return { ok: true, message: "Image added from Media Library." };
  });
}
