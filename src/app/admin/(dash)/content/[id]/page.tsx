import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getContentPageById, listInternalLinkTargets } from "@/lib/server/cms";
import { CONTENT_KIND_LABEL } from "@/lib/cms";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/admin/ui";
import { ContentEditor } from "@/components/admin/cms/content-editor";
import { Toaster } from "@/components/admin/catalog/toast";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit content page" };

export default async function EditContentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("content:view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [page, linkTargets, sp] = await Promise.all([getContentPageById(id), listInternalLinkTargets(), searchParams]);
  if (!page) notFound();
  const canEdit = can(user.role, "content:edit");

  return (
    <>
      <PageHeader
        eyebrow={`${CONTENT_KIND_LABEL[page.kind]} · #${page.id}`}
        title={page.title}
        description={`Last updated ${formatDateTime(page.updatedAt)}`}
        actions={
          <Link href="/admin/content" className="btn btn-outline">
            Back to content
          </Link>
        }
      />
      {sp.created && (
        <div role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Page created.
        </div>
      )}
      {canEdit ? (
        <ContentEditor
          page={page}
          canPublish={can(user.role, "content:publish")}
          canDelete={can(user.role, "content:delete")}
          linkTargets={linkTargets}
        />
      ) : (
        <div className="card p-5 text-sm text-slate-600">You have read-only access to this page.</div>
      )}
      <Toaster />
    </>
  );
}
