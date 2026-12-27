import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { listMediaAssets, registerMediaAsset } from "@/lib/server/media";
import { UploadError, uploadImage } from "@/lib/server/storage";
import { audit } from "@/lib/server/common";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (!can(user.role, "media:manage") && !can(user.role, "content:view") && !can(user.role, "packages:view"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams.get("q") ?? undefined;
  const folder = req.nextUrl.searchParams.get("folder") ?? undefined;
  const items = await listMediaAssets({ query: q, folder, limit: 200 });
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "media:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const fd = await req.formData();
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Choose an image file." }, { status: 400 });
    }
    const alt = String(fd.get("alt") ?? "").trim().slice(0, 255);
    const rawFolder = String(fd.get("folder") ?? "media");
    const folder = ["media", "packages", "content", "services", "categories"].includes(rawFolder) ? rawFolder : "media";

    const url = await uploadImage(file, folder);
    const fallbackAlt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
    const item = await registerMediaAsset({
      url,
      filename: file.name,
      alt: alt || fallbackAlt,
      folder,
      mimeType: file.type,
      sizeBytes: file.size,
      uploadedBy: user.id,
    });
    await audit(user.id, "media.upload", "media_asset", item.id, { url, folder });
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    const msg = err instanceof UploadError ? err.message : "Upload failed.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
