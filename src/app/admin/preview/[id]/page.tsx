import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getPackageById } from "@/lib/server/catalog";
import { getSettings } from "@/lib/server/common";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { packageHref } from "@/components/site/package-card";
import { PackageDetail } from "@/components/site/package-detail";
import { STATUS_LABEL } from "@/components/admin/catalog/schemas";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false, nocache: true } };

export default async function PreviewPage({ params }: PageProps<"/admin/preview/[id]">) {
  const user = await requirePermission("packages:view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [pkg, settings] = await Promise.all([getPackageById(id), getSettings()]);
  if (!pkg) notFound();
  const isLive = pkg.status === "published" || pkg.status === "unavailable";

  return (
    <>
      <div role="note" className="relative z-50 bg-gold-500 text-navy-900">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm sm:px-6 lg:px-8">
          <p className="font-semibold">
            Preview — status: {STATUS_LABEL[pkg.status]}
            <span className="font-normal">
              {" "}
              · {isLive ? "this package is visible on the website" : "not visible on the website"}
            </span>
          </p>
          <div className="flex gap-3">
            {can(user.role, "packages:edit") && (
              <Link href={`/admin/packages/${pkg.id}`} className="font-semibold underline">
                Edit package
              </Link>
            )}
            {isLive && (
              <Link href={packageHref(pkg)} className="underline" target="_blank">
                Live page ↗
              </Link>
            )}
          </div>
        </div>
      </div>
      <SiteHeader phone={settings.phone} email={settings.email} />
      <main className="flex-1">
        {/* Same component as the public detail page, so the preview matches exactly */}
        <PackageDetail
          pkg={pkg}
          related={[]}
          settings={settings}
          crumbs={[
            { label: "Home", href: "/" },
            pkg.kind === "safari" ? { label: "Safaris", href: "/safaris" } : { label: "Zanzibar Tours", href: "/zanzibar-tours" },
            { label: pkg.name },
          ]}
        />
      </main>
      <SiteFooter s={settings} />
    </>
  );
}
