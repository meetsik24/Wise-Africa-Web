import Link from "next/link";
import { Download, Plus, Search } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { BOOKING_STATUSES, BOOKING_STATUS_LABEL } from "@/lib/booking-status";
import { EmptyState, PageHeader, Pagination, parsePage } from "@/components/admin/ui";
import { BookingTable } from "@/components/admin/ops/booking-table";
import { bookingFiltersToParams, listBookings, listStaffOptions, parseBookingFilters } from "@/components/admin/ops/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bookings" };

const PAGE_SIZE = 25;

export default async function BookingsPage(props: PageProps<"/admin/bookings">) {
  const user = await requirePermission("bookings:view");
  const sp = await props.searchParams;
  const filters = parseBookingFilters(sp);
  const page = parsePage(sp.page);
  const [{ rows, total }, staff] = await Promise.all([listBookings(filters, { page, pageSize: PAGE_SIZE }), listStaffOptions()]);
  const params = bookingFiltersToParams(filters);
  const exportQs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1])).toString();
  const hasFilters = Object.values(params).some(Boolean);

  return (
    <>
      <PageHeader
        eyebrow="Booking management"
        title="Bookings"
        description="Search, filter and manage every booking from the website and staff."
        actions={
          <>
            <a href={`/admin/bookings/export${exportQs ? `?${exportQs}` : ""}`} className="btn btn-outline">
              <Download className="h-4 w-4" /> Export CSV
            </a>
            {can(user.role, "bookings:edit") && (
              <Link href="/admin/bookings/new" className="btn btn-primary">
                <Plus className="h-4 w-4" /> New booking
              </Link>
            )}
          </>
        }
      />

      <form method="get" className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <label htmlFor="q" className="sr-only">
            Search
          </label>
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            id="q"
            name="q"
            defaultValue={filters.q}
            placeholder="Reference, customer, email, phone or package…"
            className="input pl-9"
          />
        </div>
        <select name="status" defaultValue={filters.status ?? ""} className="input" aria-label="Status">
          <option value="">All statuses</option>
          {BOOKING_STATUSES.map((s) => (
            <option key={s} value={s}>
              {BOOKING_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <select name="kind" defaultValue={filters.kind ?? ""} className="input" aria-label="Kind">
          <option value="">Safaris & tours</option>
          <option value="safari">Safaris</option>
          <option value="zanzibar_tour">Zanzibar tours</option>
        </select>
        <select name="assigned" defaultValue={filters.assigned ?? ""} className="input" aria-label="Assigned staff">
          <option value="">Any staff</option>
          <option value="none">Unassigned</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.active ? "" : " (inactive)"}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-1 lg:grid-cols-1 xl:grid-cols-2">
          <input type="date" name="from" defaultValue={filters.from} className="input" aria-label="Travel date from" title="Travel date from" />
          <input type="date" name="to" defaultValue={filters.to} className="input" aria-label="Travel date to" title="Travel date to" />
        </div>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-6">
          <button className="btn btn-primary">Apply filters</button>
          {hasFilters && (
            <Link href="/admin/bookings" className="btn btn-ghost">
              Clear
            </Link>
          )}
        </div>
      </form>

      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title={hasFilters ? "No bookings match these filters" : "No bookings yet"} />
          </div>
        ) : (
          <BookingTable rows={rows} showAssigned />
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/bookings" params={params} />
      </div>
    </>
  );
}
