import "server-only";
import { put, del } from "@vercel/blob";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const ALLOWED = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);
export const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

export class UploadError extends Error {}

/** Uploads an image to Vercel Blob (if BLOB_READ_WRITE_TOKEN is set) or public/uploads in dev. */
export async function uploadImage(file: File, folder = "packages"): Promise<string> {
  const ext = ALLOWED.get(file.type);
  if (!ext) throw new UploadError("Only JPG, PNG, WebP or AVIF images are allowed.");
  if (file.size > MAX_IMAGE_BYTES) throw new UploadError("Image must be 6 MB or smaller.");
  const name = `${folder}/${crypto.randomUUID()}.${ext}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(name, file, { access: "public", contentType: file.type });
    return blob.url;
  }
  if (process.env.NODE_ENV === "production") {
    throw new UploadError("Image storage is not configured (BLOB_READ_WRITE_TOKEN missing).");
  }
  const dir = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(process.cwd(), "public", "uploads", name), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${name}`;
}

export async function deleteImage(url: string) {
  try {
    if (url.includes(".blob.vercel-storage.com")) {
      if (process.env.BLOB_READ_WRITE_TOKEN) await del(url);
    } else if (url.startsWith("/uploads/")) {
      const p = path.join(process.cwd(), "public", url);
      if (p.startsWith(path.join(process.cwd(), "public", "uploads"))) await unlink(p);
    }
  } catch {
    // best effort
  }
}
