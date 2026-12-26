import Image from "next/image";
import Link from "next/link";
import { asc, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { categories, groupDiscounts, packageCategories, packages } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatMoney } from "@/lib/pricing";
import { listNonArchivedPackageNames } from "@/lib/server/catalog";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/admin/ui";
import {
  CategoryActions,
  DiscountActions,
  NewCategoryButton,
  NewDiscountButton,
  type CategoryRow,
  type DiscountRow,
} from "@/components/admin/catalog/category-manager";
import { Toaster } from "@/components/admin/catalog/toast";
import { KIND_LABEL, PACKAGE_KINDS } from "@/components/admin/catalog/schemas";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const user = await requirePermission("packages:view");
  const canEditCats = can(user.role, "categories:edit");
  const canEditDiscounts = can(user.role, "packages:edit");

  const [cats, usage, discounts, pkgNames] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.kind), asc(categories.sort), asc(categories.name)),
    db
      .select({ categoryId: packageCategories.categoryId, n: count() })
      .from(packageCategories)
      .groupBy(packageCategories.categoryId),
    db
      .select({
        id: groupDiscounts.id,
        name: groupDiscounts.name,
        packageId: groupDiscounts.packageId,
        packageName: packages.name,
        minGuests: groupDiscounts.minGuests,
        percent: groupDiscounts.percent,
        amountOff: groupDiscounts.amountOff,
        active: groupDiscounts.active,
        notes: groupDiscounts.notes,
      })
      .from(groupDiscounts)
      .leftJoin(packages, eq(packages.id, groupDiscounts.packageId))
      .orderBy(desc(groupDiscounts.active), asc(groupDiscounts.minGuests)),
    canEditDiscounts ? listNonArchivedPackageNames() : Promise.resolve([]),
  ]);

  const rows: CategoryRow[] = cats.map((c) => ({
    id: c.id,
    kind: c.kind,
    name: c.name,
    slug: c.slug,
    description: c.description,
    imageUrl: c.imageUrl,
    imageAlt: c.imageAlt,
    heading: c.heading,
    metaTitle: c.metaTitle,
    metaDescription: c.metaDescription,
    sort: c.sort,
    packageCount: usage.find((u) => u.categoryId === c.id)?.n ?? 0,
  }));

  return (
    <>
      <PageHeader
        eyebrow="Catalog"
        title="Categories & group discounts"
        description="Categories group packages on the website (per type). A package can belong to several categories."
      />

      <div className="space-y-6">
        {PACKAGE_KINDS.map((kind) => {
          const list = rows.filter((r) => r.kind === kind);
          return (
            <Panel
              key={kind}
              title={kind === "safari" ? "Safari categories" : "Zanzibar tour categories"}
              actions={canEditCats ? <NewCategoryButton kind={kind} /> : undefined}
            >
              {list.length === 0 ? (
                <EmptyState title={`No ${KIND_LABEL[kind].toLowerCase()} categories yet.`} />
              ) : (
                <ul className="-my-3 divide-y divide-slate-100">
                  {list.map((c) => (
                    <li key={c.id} className="flex items-start gap-3 py-3">
                      <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md bg-slate-100">
                        {c.imageUrl && <Image src={c.imageUrl} alt="" fill sizes="64px" className="object-cover" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-navy-900">{c.name}</span>
                          <span className="text-xs text-slate-400">/{c.slug}</span>
                          <Badge tone={c.packageCount ? "blue" : "gray"}>
                            {c.packageCount} package{c.packageCount === 1 ? "" : "s"}
                          </Badge>
                          <span className="text-xs text-slate-400">sort {c.sort}</span>
                        </div>
                        {c.description && <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{c.description}</p>}
                        {c.packageCount > 0 && (
                          <Link href={`/admin/packages?kind=${c.kind}&category=${c.id}&status=all`} className="text-xs text-navy-700 hover:underline">
                            View packages
                          </Link>
                        )}
                      </div>
                      {canEditCats && <CategoryActions cat={c} />}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          );
        })}

        <Panel
          title="Group discounts"
          description="Discounts for larger groups are applied by staff on quotations only. They never change the listed chart prices on the website."
          actions={canEditDiscounts ? <NewDiscountButton packages={pkgNames} /> : undefined}
        >
          {discounts.length === 0 ? (
            <EmptyState title="No group discounts." />
          ) : (
            <ul className="-my-3 divide-y divide-slate-100">
              {discounts.map((d: DiscountRow) => (
                <li key={d.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-navy-900">{d.name}</span>
                      <Badge tone={d.active ? "green" : "gray"}>{d.active ? "Active" : "Inactive"}</Badge>
                    </div>
                    <p className="text-sm text-slate-600">
                      {d.percent ? `${Number(d.percent)}% off` : d.amountOff ? `${formatMoney(d.amountOff)} off` : "Amount not set"} · {d.minGuests}+ guests ·{" "}
                      {d.packageName ?? "All packages"}
                    </p>
                    {d.notes && <p className="text-xs text-slate-500">{d.notes}</p>}
                  </div>
                  {canEditDiscounts && <DiscountActions d={d} packages={pkgNames} />}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Toaster />
    </>
  );
}
