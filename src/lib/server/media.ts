import "server-only";
import { and, count, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, contentPages, mediaAssets, packageImages, packages, services, type MediaAsset } from "@/db/schema";
import { replaceImageAlt } from "@/lib/html-content";
import { deleteImage } from "@/lib/server/storage";

export async function listMediaAssets(opts?: { query?: string; folder?: string; limit?: number }): Promise<MediaAsset[]> {
  const conds = [];
  if (opts?.folder && opts.folder !== "all") conds.push(eq(mediaAssets.folder, opts.folder));
  if (opts?.query?.trim()) {
    const q = `%${opts.query.trim().replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    conds.push(or(ilike(mediaAssets.filename, q), ilike(mediaAssets.alt, q), ilike(mediaAssets.caption, q), ilike(mediaAssets.url, q)));
  }
  return db
    .select()
    .from(mediaAssets)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(mediaAssets.createdAt), desc(mediaAssets.id))
    .limit(opts?.limit ?? 200);
}

export async function getMediaAssetById(id: number): Promise<MediaAsset | null> {
  const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
  return row ?? null;
}

/** Register an uploaded image in the central Media Library (idempotent on URL). */
export async function registerMediaAsset(input: {
  url: string;
  filename: string;
  alt?: string | null;
  caption?: string | null;
  folder?: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
  uploadedBy?: number | null;
}): Promise<MediaAsset> {
  const filename = (input.filename || input.url.split("/").pop() || "image").slice(0, 255);
  const alt = input.alt?.trim() ? input.alt.trim().slice(0, 255) : null;
  const caption = input.caption?.trim() ? input.caption.trim().slice(0, 300) : null;
  const [row] = await db
    .insert(mediaAssets)
    .values({
      url: input.url,
      filename,
      alt,
      caption,
      folder: (input.folder || "media").slice(0, 60),
      mimeType: input.mimeType ?? null,
      sizeBytes: input.sizeBytes ?? null,
      uploadedBy: input.uploadedBy ?? null,
    })
    .onConflictDoUpdate({
      target: mediaAssets.url,
      set: {
        ...(alt ? { alt } : {}),
        updatedAt: new Date(),
      },
    })
    .returning();
  return row;
}

/** Count references across packages, categories, services and CMS pages (cover, share and in-text images) before deleting a file. */
export async function countMediaReferences(url: string): Promise<number> {
  const [[{ p }], [{ c }], [{ s }], [{ h }], [{ d }]] = await Promise.all([
    db.select({ p: count() }).from(packageImages).where(eq(packageImages.url, url)),
    db.select({ c: count() }).from(categories).where(eq(categories.imageUrl, url)),
    db.select({ s: count() }).from(services).where(or(eq(services.imageUrl, url), sql`position(${url} in coalesce(${services.description}, '')) > 0`)),
    db.select({ h: count() }).from(contentPages).where(or(eq(contentPages.heroImageUrl, url), eq(contentPages.ogImageUrl, url), sql`position(${url} in coalesce(${contentPages.body}, '')) > 0`)),
    db.select({ d: count() }).from(packages).where(or(eq(packages.ogImageUrl, url), sql`position(${url} in coalesce(${packages.description}, '')) > 0`)),
  ]);
  return p + c + s + h + d;
}

/** Images are shared between pages and the Media Library: only remove the file when nothing uses or lists it any more. */
export async function deleteImageIfUnused(url: string): Promise<void> {
  const [refs, [{ m }]] = await Promise.all([
    countMediaReferences(url),
    db.select({ m: count() }).from(mediaAssets).where(eq(mediaAssets.url, url)),
  ]);
  if (refs === 0 && m === 0) await deleteImage(url);
}

/**
 * Copy new library alt text to every place that shows the image with the old text (or none).
 * Alt text written specially for one tour or page is left alone. Returns the number of places updated.
 */
export async function syncMediaAlt(asset: Pick<MediaAsset, "url" | "alt" | "filename">, alt: string): Promise<number> {
  const { url } = asset;
  const old = [...new Set(["", asset.alt?.trim() ?? "", asset.filename])];
  const isOld = (value: string) => old.includes(value.trim());
  const inText = (column: typeof contentPages.body | typeof services.description | typeof packages.description) =>
    sql`position(${url} in coalesce(${column}, '')) > 0`;

  return db.transaction(async (tx) => {
    const direct = [
      await tx
        .update(packageImages)
        .set({ alt })
        .where(and(eq(packageImages.url, url), or(isNull(packageImages.alt), inArray(packageImages.alt, old))))
        .returning({ id: packageImages.id }),
      await tx
        .update(categories)
        .set({ imageAlt: alt })
        .where(and(eq(categories.imageUrl, url), or(isNull(categories.imageAlt), inArray(categories.imageAlt, old))))
        .returning({ id: categories.id }),
      await tx
        .update(services)
        .set({ imageAlt: alt })
        .where(and(eq(services.imageUrl, url), or(isNull(services.imageAlt), inArray(services.imageAlt, old))))
        .returning({ id: services.id }),
      await tx
        .update(contentPages)
        .set({ heroImageAlt: alt })
        .where(and(eq(contentPages.heroImageUrl, url), or(isNull(contentPages.heroImageAlt), inArray(contentPages.heroImageAlt, old))))
        .returning({ id: contentPages.id }),
    ];
    let n = direct.reduce((sum, rows) => sum + rows.length, 0);

    for (const row of await tx.select({ id: contentPages.id, text: contentPages.body }).from(contentPages).where(inText(contentPages.body))) {
      const next = replaceImageAlt(row.text ?? "", url, isOld, alt);
      if (next === row.text) continue;
      await tx.update(contentPages).set({ body: next }).where(eq(contentPages.id, row.id));
      n++;
    }
    for (const row of await tx.select({ id: services.id, text: services.description }).from(services).where(inText(services.description))) {
      const next = replaceImageAlt(row.text ?? "", url, isOld, alt);
      if (next === row.text) continue;
      await tx.update(services).set({ description: next }).where(eq(services.id, row.id));
      n++;
    }
    for (const row of await tx.select({ id: packages.id, text: packages.description }).from(packages).where(inText(packages.description))) {
      const next = replaceImageAlt(row.text ?? "", url, isOld, alt);
      if (next === row.text) continue;
      await tx.update(packages).set({ description: next }).where(eq(packages.id, row.id));
      n++;
    }
    return n;
  });
}
