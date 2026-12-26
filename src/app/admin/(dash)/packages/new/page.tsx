import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { listCategories } from "@/lib/server/catalog";
import { listInternalLinkTargets } from "@/lib/server/cms";
import { PageHeader } from "@/components/admin/ui";
import { PackageEditor } from "@/components/admin/catalog/package-editor";
import { ImageManager } from "@/components/admin/catalog/image-manager";
import { Toaster } from "@/components/admin/catalog/toast";
import { emptyEditorState } from "@/components/admin/catalog/editor-state";

export const metadata = { title: "New package" };

export default async function NewPackagePage({ searchParams }: PageProps<"/admin/packages/new">) {
  const user = await requirePermission("packages:edit");
  const { kind } = await searchParams;
  const [cats, linkTargets] = await Promise.all([listCategories(), listInternalLinkTargets()]);
  const initial = emptyEditorState(kind === "safari" ? "safari" : "zanzibar_tour");
  return (
    <>
      <PageHeader
        eyebrow="Tours & Packages"
        title="New package"
        description="Create a Zanzibar tour or safari. It is saved as a draft until you publish it."
        actions={
          <Link href="/admin/packages" className="btn btn-outline">
            Back to list
          </Link>
        }
      />
      <PackageEditor
        id={null}
        initial={initial}
        version="new"
        categories={cats.map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
        canPublishPerm={can(user.role, "packages:publish")}
        imageCount={0}
        images={<ImageManager packageId={null} images={[]} canEdit />}
        publicUrl={null}
        linkTargets={linkTargets}
      />
      <Toaster />
    </>
  );
}
