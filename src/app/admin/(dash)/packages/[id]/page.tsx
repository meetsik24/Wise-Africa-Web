import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatDateTime } from "@/lib/format";
import { getPackageById, listCategories } from "@/lib/server/catalog";
import { listInternalLinkTargets } from "@/lib/server/cms";
import { PageHeader } from "@/components/admin/ui";
import { PackageStatusBadge } from "@/components/admin/status-badges";
import { PackageEditor } from "@/components/admin/catalog/package-editor";
import { ImageManager } from "@/components/admin/catalog/image-manager";
import { PackageRowActions } from "@/components/admin/catalog/row-actions";
import { Toaster } from "@/components/admin/catalog/toast";
import { toEditorState } from "@/components/admin/catalog/editor-state";
import { KIND_LABEL } from "@/components/admin/catalog/schemas";
import { packageHref } from "@/components/site/package-card";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import { count, eq } from "drizzle-orm";

export async function generateMetadata({ params }: PageProps<"/admin/packages/[id]">) {
  const id = Number((await params).id);
  const pkg = Number.isInteger(id) && id > 0 ? await getPackageById(id) : null;
  return { title: pkg ? `Edit: ${pkg.name}` : "Package" };
}

export default async function EditPackagePage({ params, searchParams }: PageProps<"/admin/packages/[id]">) {
  const user = await requirePermission("packages:view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [pkg, cats, [{ n: bookingCount }], linkTargets] = await Promise.all([
    getPackageById(id),
    listCategories(),
    db.select({ n: count() }).from(bookings).where(eq(bookings.packageId, id)),
    listInternalLinkTargets(),
  ]);
  if (!pkg) notFound();
  const sp = await searchParams;
  const canEdit = can(user.role, "packages:edit");
  const perms = { edit: canEdit, publish: can(user.role, "packages:publish"), delete: can(user.role, "packages:delete") };
  const isPublic = pkg.status === "published" || pkg.status === "unavailable";

  return (
    <>
      <PageHeader
        eyebrow={`${KIND_LABEL[pkg.kind]} · #${pkg.id}`}
        title={pkg.name}
        description={`Last updated ${formatDateTime(pkg.updatedAt)}${bookingCount ? ` · ${bookingCount} booking${bookingCount === 1 ? "" : "s"}` : ""}`}
        actions={
          <>
            <PackageStatusBadge status={pkg.status} />
            <PackageRowActions
              pkg={{ id: pkg.id, name: pkg.name, status: pkg.status, bookings: bookingCount }}
              options={pkg.priceOptions}
              perms={perms}
              onEditPage
            />
            <Link href="/admin/packages" className="btn btn-outline">
              Back to list
            </Link>
          </>
        }
      />
      {(sp.created || sp.duplicated) && (
        <div role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {sp.created ? "Package created. You can now upload images." : "Duplicated as a draft. Review the name, slug and prices before publishing."}
        </div>
      )}
      {canEdit ? (
        <PackageEditor
          id={pkg.id}
          initial={toEditorState(pkg)}
          version={pkg.updatedAt.toISOString()}
          categories={cats.map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
          canPublishPerm={perms.publish}
          imageCount={pkg.images.length}
          images={<ImageManager packageId={pkg.id} images={pkg.images} canEdit={canEdit} />}
          publicUrl={isPublic ? packageHref(pkg) : null}
          linkTargets={linkTargets}
        />
      ) : (
        <div className="card p-5 text-sm text-slate-600">
          You can view this package but not edit it.{" "}
          <Link href={`/admin/preview/${pkg.id}`} className="text-navy-700 underline">
            Open the preview
          </Link>
          .
        </div>
      )}
      <Toaster />
    </>
  );
}
