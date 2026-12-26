import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { listAllServices } from "@/lib/server/cms";
import { formatMoney } from "@/lib/pricing";
import { CONTENT_STATUS_LABEL, servicePublicPath } from "@/lib/cms";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/admin/ui";
import { Toaster } from "@/components/admin/catalog/toast";

export const dynamic = "force-dynamic";
export const metadata = { title: "Services" };

const STATUS_TONE = {
  published: "green",
  draft: "amber",
  archived: "gray",
} as const;

export default async function AdminServicesPage() {
  await requirePermission("services:edit");
  const list = await listAllServices();

  return (
    <>
      <PageHeader
        eyebrow="Catalog"
        title="Services"
        description="Manage WiseAfrica services such as Transfer and Car Hire, displayed on /services and selectable during booking."
        actions={
          <Link href="/admin/services/new" className="btn btn-primary">
            <Plus className="h-4 w-4" /> New service
          </Link>
        }
      />

      <Panel title={`All services (${list.length})`}>
        {list.length === 0 ? (
          <EmptyState title="No services yet">
            Create Transfer, Car Hire or other add-on services to show them in the Services section.
          </EmptyState>
        ) : (
          <ul className="-my-3 divide-y divide-slate-100">
            {list.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-4 py-3.5">
                <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {s.imageUrl && <Image src={s.imageUrl} alt={s.imageAlt || s.name} fill sizes="80px" className="object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/services/${s.id}`} className="font-semibold text-navy-900 hover:underline">
                      {s.name}
                    </Link>
                    <Badge tone={STATUS_TONE[s.status]}>{CONTENT_STATUS_LABEL[s.status]}</Badge>
                    {s.featured && <Badge tone="blue">Featured</Badge>}
                    <span className="text-xs text-slate-400">{servicePublicPath(s.slug)}</span>
                  </div>
                  <p className="mt-0.5 text-sm font-medium text-slate-700">
                    {s.priceAmount ? `${formatMoney(s.priceAmount, s.currency)} ${s.priceUnit}` : "Price on Request"}
                    {s.vehicleOptions.length > 0 && (
                      <span className="ml-2 font-normal text-slate-500">· Vehicles: {s.vehicleOptions.join(", ")}</span>
                    )}
                  </p>
                  {s.shortDescription && <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{s.shortDescription}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {s.status === "published" && (
                    <Link href={servicePublicPath(s.slug)} target="_blank" className="btn btn-ghost text-xs">
                      View ↗
                    </Link>
                  )}
                  <Link href={`/admin/services/${s.id}`} className="btn btn-outline text-xs">
                    Edit
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Toaster />
    </>
  );
}
