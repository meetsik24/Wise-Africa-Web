import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { listInternalLinkTargets } from "@/lib/server/cms";
import { PageHeader } from "@/components/admin/ui";
import { ServiceEditor } from "@/components/admin/cms/service-editor";
import { Toaster } from "@/components/admin/catalog/toast";

export const dynamic = "force-dynamic";
export const metadata = { title: "New service" };

export default async function NewServicePage() {
  await requirePermission("services:edit");
  const linkTargets = await listInternalLinkTargets();

  return (
    <>
      <PageHeader
        eyebrow="Services"
        title="New service"
        description="Add a new bookable service (e.g. Transfer, Car Hire, Equipment Rental)."
        actions={
          <Link href="/admin/services" className="btn btn-outline">
            Back to services
          </Link>
        }
      />
      <ServiceEditor service={null} linkTargets={linkTargets} />
      <Toaster />
    </>
  );
}
