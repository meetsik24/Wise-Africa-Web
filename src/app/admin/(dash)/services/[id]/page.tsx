import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { getServiceById, listInternalLinkTargets } from "@/lib/server/cms";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/admin/ui";
import { ServiceEditor } from "@/components/admin/cms/service-editor";
import { Toaster } from "@/components/admin/catalog/toast";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit service" };

export default async function EditServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("services:edit");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [service, linkTargets, sp] = await Promise.all([getServiceById(id), listInternalLinkTargets(), searchParams]);
  if (!service) notFound();

  return (
    <>
      <PageHeader
        eyebrow={`Service · #${service.id}`}
        title={service.name}
        description={`Last updated ${formatDateTime(service.updatedAt)}`}
        actions={
          <Link href="/admin/services" className="btn btn-outline">
            Back to services
          </Link>
        }
      />
      {sp.created && (
        <div role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Service created.
        </div>
      )}
      <ServiceEditor service={service} linkTargets={linkTargets} />
      <Toaster />
    </>
  );
}
