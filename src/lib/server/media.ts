import "server-only";
import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { categories, contentPages, mediaAssets, packageImages, services, type MediaAsset } from "@/db/schema";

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

/** Count references across packages, categories, services, and CMS hero images before deleting a blob file. */
export async function countMediaReferences(url: string): Promise<number> {
  const [[{ p }], [{ c }], [{ s }], [{ h }]] = await Promise.all([
    db.select({ p: count() }).from(packageImages).where(eq(packageImages.url, url)),
    db.select({ c: count() }).from(categories).where(eq(categories.imageUrl, url)),
    db.select({ s: count() }).from(services).where(eq(services.imageUrl, url)),
    db.select({ h: count() }).from(contentPages).where(eq(contentPages.heroImageUrl, url)),
  ]);
  return p + c + s + h;
}
