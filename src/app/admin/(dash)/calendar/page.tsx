import Link from "next/link";
import { and, asc, eq, gte, lte, notInArray } from "drizzle-orm";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { db } from "@/db";
import { bookings, customers, packages } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { todayISO } from "@/lib/pricing";
import { BOOKING_STATUSES, BOOKING_STATUS_LABEL, BOOKING_STATUS_TONE } from "@/lib/booking-status";
import { EmptyState, PageHeader } from "@/components/admin/ui";
import { BookingStatusBadge } from "@/components/admin/status-badges";
import { TONE_HEX } from "@/components/admin/ops/booking-table";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calendar" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export default async function CalendarPage(props: PageProps<"/admin/calendar">) {
  await requirePermission("calendar:view");
  const sp = await props.searchParams;
  const today = todayISO();
  const raw = typeof sp.m === "string" ? sp.m : "";
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : today.slice(0, 7);
  const [y, m] = ym.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const first = `${ym}-01`;
  const last = `${ym}-${String(daysInMonth).padStart(2, "0")}`;

  const rows = await db
    .select({
      id: bookings.id,
      reference: bookings.reference,
      packageName: bookings.packageName,
      kind: packages.kind,
      travelDate: bookings.travelDate,
      guests: bookings.guests,
      status: bookings.status,
      customerName: customers.name,
      bookingType: bookings.bookingType,
    })
    .from(bookings)
    .innerJoin(customers, eq(customers.id, bookings.customerId))
    .leftJoin(packages, eq(packages.id, bookings.packageId))
    .where(and(gte(bookings.travelDate, first), lte(bookings.travelDate, last), notInArray(bookings.status, ["cancelled", "refunded"])))
    .orderBy(asc(bookings.travelDate), asc(bookings.packageName));

  const byDay = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = r.travelDate!;
    byDay.set(k, [...(byDay.get(k) ?? []), r]);
  }
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday-first
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);
  const monthLabel = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const totalGuests = rows.reduce((s, r) => s + r.guests, 0);

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Calendar"
        description={`${rows.length} departure${rows.length === 1 ? "" : "s"} · ${totalGuests} guests in ${monthLabel} (cancelled and refunded hidden)`}
        actions={
          <div className="flex items-center gap-2">
            <Link href={`/admin/calendar?m=${shiftMonth(ym, -1)}`} className="btn btn-outline px-2" aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Link>
            <span className="min-w-36 text-center font-semibold text-navy-900">{monthLabel}</span>
            <Link href={`/admin/calendar?m=${shiftMonth(ym, 1)}`} className="btn btn-outline px-2" aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Link>
            {ym !== today.slice(0, 7) && (
              <Link href="/admin/calendar" className="btn btn-ghost">
                Today
              </Link>
            )}
          </div>
        }
      />

      {/* Month grid (tablet & desktop) */}
      <div className="card hidden overflow-hidden md:block">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {WEEKDAYS.map((d) => (
            <div key={d} className="px-2 py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, i) => (
            <div key={i} className={`min-h-28 border-r border-b border-slate-100 p-1.5 ${day ? "bg-white" : "bg-slate-50/60"} ${i % 7 === 6 ? "border-r-0" : ""}`}>
              {day && (
                <>
                  <div className={`mb-1 text-xs font-semibold ${day === today ? "inline-flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-white" : "text-slate-500"}`}>
                    {Number(day.slice(8))}
                  </div>
                  <div className="space-y-1">
                    {(byDay.get(day) ?? []).map((b) => (
                      <Link
                        key={b.id}
                        href={`/admin/bookings/${b.id}`}
                        title={`${b.reference} · ${b.packageName} · ${b.customerName} · ${b.guests} guests · ${BOOKING_STATUS_LABEL[b.status]}`}
                        className="block truncate rounded border-l-[3px] bg-slate-50 px-1.5 py-1 text-[11px] leading-tight text-slate-700 hover:bg-slate-100"
                        style={{ borderLeftColor: TONE_HEX[BOOKING_STATUS_TONE[b.status]] }}
                      >
                        <span className="font-semibold">{b.guests}×</span> {b.packageName}
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* List view (phones) */}
      <div className="space-y-3 md:hidden">
        {rows.length === 0 && <EmptyState title="No departures this month" />}
        {[...byDay.entries()].map(([day, list]) => (
          <section key={day} className="card overflow-hidden">
            <h2 className={`px-4 py-2 text-sm font-semibold ${day === today ? "bg-navy-900 text-white" : "bg-slate-50 text-navy-900"}`}>
              {new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
            </h2>
            <ul className="divide-y divide-slate-100">
              {list.map((b) => (
                <li key={b.id}>
                  <Link href={`/admin/bookings/${b.id}`} className="flex items-center gap-3 px-4 py-3">
                    <span className="h-8 w-1 rounded-full" style={{ background: TONE_HEX[BOOKING_STATUS_TONE[b.status]] }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-800">{b.packageName}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {b.reference} · {b.customerName} · {b.guests} guest{b.guests === 1 ? "" : "s"}
                      </span>
                    </span>
                    <BookingStatusBadge status={b.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        {BOOKING_STATUSES.filter((s) => s !== "cancelled" && s !== "refunded").map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: TONE_HEX[BOOKING_STATUS_TONE[s]] }} />
            {BOOKING_STATUS_LABEL[s]}
          </span>
        ))}
      </div>
    </>
  );
}
