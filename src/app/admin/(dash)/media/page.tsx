import { requirePermission } from "@/lib/auth";
import { listMediaAssets } from "@/lib/server/media";
import { PageHeader } from "@/components/admin/ui";
import { MediaLibraryManager } from "@/components/admin/media/media-library-manager";
import { Toaster } from "@/components/admin/catalog/toast";

export const dynamic = "force-dynamic";
export const metadata = { title: "Media Library" };

export default async function AdminMediaLibraryPage() {
  await requirePermission("media:manage");
  const items = await listMediaAssets({ limit: 250 });

  return (
    <>
      <PageHeader
        eyebrow="Content & SEO"
        title="Media Library"
        description="Upload, browse, edit alt text, and reuse images across blog posts, destination pages, landing pages, services, categories, and tours."
      />
      <MediaLibraryManager items={items} />
      <Toaster />
    </>
  );
}
