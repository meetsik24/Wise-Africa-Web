import Link from "next/link";
import Image from "next/image";
import { and, asc, count, desc, eq, exists, gte, ilike, inArray, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { Pencil, Plus } from "lucide-react";
import { db } from "@/db";
import { bookings, categories, packageCategories, packageImages, packagePriceOptions, packages } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getDisplayPrices } from "@/lib/pricing";
import { formatDate } from "@/lib/format";
import { listCategories } from "@/lib/server/catalog";
import { EmptyState, PageHeader, Pagination, param, parsePage } from "@/components/admin/ui";
import { PackageStatusBadge } from "@/components/admin/status-badges";
import { PackageRowActions, QuickStatus, type RowOption } from "@/components/admin/catalog/row-actions";
import { Toaster } from "@/components/admin/catalog/toast";
import { KIND_LABEL, PACKAGE_STATUSES, STATUS_LABEL } from "@/components/admin/catalog/schemas";

export const metadata = { title: "Tours & Packages" };

const PAGE_SIZE = 20;

const DURATIONS = {
  day: "Day tour (≤ 1 day)",
  "2-3": "2–3 days",
  "4-6": "4–6 days",
  "7+": "7+ days",
} as const;
const BOOKING_FILTERS = {
  shared: "Has shared price",
  private: "Has private price",
  both: "Shared and private",
  shared_only: "Shared only",
  private_only: "Private only",
} as const;

function hasOption(type: "shared" | "private") {
  return exists(
    db
      .select({ one: sql`1` })
      .from(packagePriceOptions)
      .where(
        and(
          eq(packagePriceOptions.packageId, packages.id),
          eq(packagePriceOptions.bookingType, type),
          eq(packagePriceOptions.active, true),
        ),
      ),
  );
}

export default async function PackagesPage({ searchParams }: PageProps<"/admin/packages">) {
  const user = await requirePermission("packages:view");
  const sp = await searchParams;
  const q = param(sp.q);
  const kind = param(sp.kind);
  const status = param(sp.status);
  const category = Number(param(sp.category)) || undefined;
  const duration = param(sp.duration) as keyof typeof DURATIONS | undefined;
  const booking = param(sp.booking) as keyof typeof BOOKING_FILTERS | undefined;
  const page = parsePage(sp.page);
  const perms = {
    edit: can(user.role, "packages:edit"),
    publish: can(user.role, "packages:publish"),
    delete: can(user.role, "packages:delete"),
  };

  const conds: (SQL | undefined)[] = [];
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    conds.push(or(ilike(packages.name, like), ilike(packages.destination, like), ilike(packages.slug, like)));
  }
  if (kind === "safari" || kind === "zanzibar_tour") conds.push(eq(packages.kind, kind));
  if (status && (PACKAGE_STATUSES as readonly string[]).includes(status))
    conds.push(eq(packages.status, status as (typeof PACKAGE_STATUSES)[number]));
  else if (status !== "all") conds.push(ne(packages.status, "archived"));
  if (category)
    conds.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(packageCategories)
          .where(and(eq(packageCategories.packageId, packages.id), eq(packageCategories.categoryId, category))),
      ),
    );
  if (duration === "day") conds.push(or(isNull(packages.durationDays), lte(packages.durationDays, 1)));
  if (duration === "2-3") conds.push(and(gte(packages.durationDays, 2), lte(packages.durationDays, 3)));
  if (duration === "4-6") conds.push(and(gte(packages.durationDays, 4), lte(packages.durationDays, 6)));
  if (duration === "7+") conds.push(gte(packages.durationDays, 7));
  if (booking === "shared") conds.push(hasOption("shared"));
  if (booking === "private") conds.push(hasOption("private"));
  if (booking === "both") conds.push(and(hasOption("shared"), hasOption("private")));
  if (booking === "shared_only") conds.push(and(hasOption("shared"), sql`not ${hasOption("private")}`));
  if (booking === "private_only") conds.push(and(hasOption("private"), sql`not ${hasOption("shared")}`));
  const where = and(...conds);

  const [[{ total }], rows, allCategories] = await Promise.all([
    db.select({ total: count() }).from(packages).where(where),
    db
      .select()
      .from(packages)
      .where(where)
      .orderBy(desc(packages.updatedAt), asc(packages.name))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    listCategories(),
  ]);

  const ids = rows.map((r) => r.id);
  const [opts, cats, imgs, bookingCounts] = ids.length
    ? await Promise.all([
        db
          .select()
          .from(packagePriceOptions)
          .where(inArray(packagePriceOptions.packageId, ids))
          .orderBy(asc(packagePriceOptions.sort), asc(packagePriceOptions.id)),
        db
          .select({ packageId: packageCategories.packageId, name: categories.name })
          .from(packageCategories)
          .innerJoin(categories, eq(categories.id, packageCategories.categoryId))
          .where(inArray(packageCategories.packageId, ids))
          .orderBy(asc(categories.sort)),
        db
          .select({ packageId: packageImages.packageId, url: packageImages.url, isPrimary: packageImages.isPrimary })
          .from(packageImages)
          .where(inArray(packageImages.packageId, ids))
          .orderBy(desc(packageImages.isPrimary), asc(packageImages.sort), asc(packageImages.id)),
        db
          .select({ packageId: bookings.packageId, n: count() })
          .from(bookings)
          .where(inArray(bookings.packageId, ids))
          .groupBy(bookings.packageId),
      ])
    : [[], [], [], []];

  const view = rows.map((p) => {
    const options: RowOption[] = opts
      .filter((o) => o.packageId === p.id)
      .map((o) => ({
        id: o.id,
        bookingType: o.bookingType,
        label: o.label,
        priceAmount: o.priceAmount,
        currency: o.currency,
        priceBasis: o.priceBasis,
        isFromPrice: o.isFromPrice,
        minimumGuests: o.minimumGuests,
        maximumGuests: o.maximumGuests,
        validFrom: o.validFrom,
        validTo: o.validTo,
        active: o.active,
      }));
    const prices = getDisplayPrices(options);
    return {
      p,
      options,
      prices,
      cats: cats.filter((c) => c.packageId === p.id).map((c) => c.name),
      thumb: imgs.find((i) => i.packageId === p.id)?.url ?? null,
      bookings: bookingCounts.find((b) => b.packageId === p.id)?.n ?? 0,
    };
  });

  const filterParams = { q, kind, status, category: category ? String(category) : undefined, duration, booking };
  const hasFilters = Object.values(filterParams).some(Boolean);
  const visibleCategories = kind ? allCategories.filter((c) => c.kind === kind) : allCategories;

  return (
    <>
      <PageHeader
        eyebrow="Catalog"
        title="Tours & Packages"
        description="Zanzibar day tours and Tanzania safaris. Prices shown exactly as customers see them."
        actions={
          perms.edit && (
            <Link href="/admin/packages/new" className="btn btn-primary">
              <Plus className="h-4 w-4" /> New package
            </Link>
          )
        }
      />

      <form className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6" role="search">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="q">
            Search
          </label>
          <input id="q" name="q" defaultValue={q} placeholder="Name or destination…" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="kind">
            Type
          </label>
          <select id="kind" name="kind" defaultValue={kind ?? ""} className="input">
            <option value="">All types</option>
            <option value="zanzibar_tour">Zanzibar tours</option>
            <option value="safari">Safaris</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="category">
            Category
          </label>
          <select id="category" name="category" defaultValue={category ?? ""} className="input">
            <option value="">All categories</option>
            {visibleCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {kind ? "" : c.kind === "safari" ? " (safari)" : " (Zanzibar)"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="status">
            Status
          </label>
          <select id="status" name="status" defaultValue={status ?? ""} className="input">
            <option value="">Active (not archived)</option>
            {PACKAGE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
            <option value="all">All incl. archived</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="duration">
            Duration
          </label>
          <select id="duration" name="duration" defaultValue={duration ?? ""} className="input">
            <option value="">Any duration</option>
            {Object.entries(DURATIONS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="booking">
            Booking type
          </label>
          <select id="booking" name="booking" defaultValue={booking ?? ""} className="input">
            <option value="">Any booking type</option>
            {Object.entries(BOOKING_FILTERS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5 lg:justify-end">
          {hasFilters && (
            <Link href="/admin/packages" className="btn btn-ghost">
              Clear
            </Link>
          )}
          <button className="btn btn-primary">Apply filters</button>
        </div>
      </form>

      {view.length === 0 ? (
        <EmptyState title="No packages match these filters.">
          {perms.edit && (
            <Link href="/admin/packages/new" className="text-navy-700 underline">
              Create a package
            </Link>
          )}
        </EmptyState>
      ) : (
        <div className="card overflow-hidden">
          {/* Desktop / tablet table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {["Package", "Type & categories", "Duration", "Shared price", "Private price", "Status", "Updated", ""].map((h) => (
                    <th key={h} className="px-3 py-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-slate-500 uppercase">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {view.map(({ p, options, prices, cats, thumb, bookings: nb }) => (
                  <tr key={p.id} className="align-top hover:bg-slate-50/60">
                    <td className="px-3 py-3">
                      <div className="flex min-w-56 items-start gap-3">
                        <Thumb url={thumb} />
                        <div>
                          <Link href={`/admin/packages/${p.id}`} className="font-semibold text-navy-900 hover:underline">
                            {p.name}
                          </Link>
                          <div className="text-xs text-slate-500">{p.destination ?? "— no destination —"}</div>
                          {p.featured && <span className="block text-xs font-medium text-gold-600">★ Featured</span>}
                          {perms.edit && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              <Link
                                href={`/admin/packages/${p.id}`}
                                className="inline-flex items-center gap-1 rounded-md border border-navy-200 bg-navy-50 px-2 py-0.5 text-xs font-semibold text-navy-900 hover:bg-navy-100"
                              >
                                <Pencil className="h-3 w-3" /> Edit content &amp; SEO
                              </Link>
                              <Link
                                href={`/admin/packages/${p.id}#seo-metadata`}
                                className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-600 hover:border-navy-600 hover:text-navy-900"
                              >
                                SEO fields
                              </Link>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-xs font-medium text-slate-700">{KIND_LABEL[p.kind]}</div>
                      <div className="mt-0.5 max-w-48 text-xs text-slate-500">{cats.join(", ") || "—"}</div>
                    </td>
                    <td className="max-w-40 px-3 py-3 text-xs text-slate-600">{p.durationLabel ?? (p.durationDays ? `${p.durationDays} days` : "—")}</td>
                    <td className="px-3 py-3">
                      <PriceCell d={prices.shared} />
                    </td>
                    <td className="px-3 py-3">
                      <PriceCell d={prices.private} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col items-start gap-1.5">
                        <PackageStatusBadge status={p.status} />
                        <QuickStatus pkg={{ id: p.id, name: p.name, status: p.status, bookings: nb }} perms={perms} />
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap text-slate-500">{formatDate(p.updatedAt)}</td>
                    <td className="px-3 py-3">
                      <PackageRowActions pkg={{ id: p.id, name: p.name, status: p.status, bookings: nb }} options={options} perms={perms} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone cards */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {view.map(({ p, options, prices, cats, thumb, bookings: nb }) => (
              <li key={p.id} className="p-4">
                <div className="flex gap-3">
                  <Thumb url={thumb} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/admin/packages/${p.id}`} className="font-semibold text-navy-900">
                        {p.name}
                      </Link>
                      <PackageStatusBadge status={p.status} />
                    </div>
                    <div className="text-xs text-slate-500">
                      {KIND_LABEL[p.kind]} · {p.durationLabel ?? "—"}
                    </div>
                    {cats.length > 0 && <div className="text-xs text-slate-500">{cats.join(", ")}</div>}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-500 uppercase">Shared</div>
                    <PriceCell d={prices.shared} />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-500 uppercase">Private</div>
                    <PriceCell d={prices.private} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <QuickStatus pkg={{ id: p.id, name: p.name, status: p.status, bookings: nb }} perms={perms} />
                  <PackageRowActions pkg={{ id: p.id, name: p.name, status: p.status, bookings: nb }} options={options} perms={perms} />
                </div>
              </li>
            ))}
          </ul>

          <div className="border-t border-slate-100">
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/packages" params={filterParams} />
          </div>
        </div>
      )}
      <Toaster />
    </>
  );
}

function Thumb({ url }: { url: string | null }) {
  return (
    <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md bg-slate-100">
      {url && <Image src={url} alt="" fill sizes="64px" className="object-cover" />}
    </div>
  );
}

function PriceCell({ d }: { d: ReturnType<typeof getDisplayPrices>["shared"] }) {
  if (!d) return <span className="text-xs text-slate-400">—</span>;
  return (
    <div className="min-w-28 leading-tight">
      <div className={`text-xs font-semibold ${d.priceOnRequest ? "text-amber-700" : "text-navy-900"}`}>{d.priceText}</div>
      {d.guestsText && <div className="text-[11px] text-slate-500">{d.guestsText}</div>}
    </div>
  );
}
