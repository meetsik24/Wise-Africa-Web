import "server-only";
import { and, count, desc, eq, gte, ilike, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { bookingStatusEnum, bookings, customers, packages, users, type BookingStatus } from "@/db/schema";
import { formatMoney, todayISO } from "@/lib/pricing";

// ---------- Date ranges (Tanzania time, EAT = UTC+3) ----------
export const RANGE_OPTIONS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "month", label: "This month" },
  { key: "year", label: "This year" },
] as const;
export type RangeKey = (typeof RANGE_OPTIONS)[number]["key"];

export function eatStart(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00+03:00`);
}

export function addDaysISO(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function resolveRange(key: string | undefined): { key: RangeKey; label: string; from: Date; to: Date } {
  const found = RANGE_OPTIONS.find((r) => r.key === key) ?? RANGE_OPTIONS[2];
  const today = todayISO();
  let fromISO = today;
  if (found.key === "7d") fromISO = addDaysISO(today, -6);
  if (found.key === "30d") fromISO = addDaysISO(today, -29);
  if (found.key === "month") fromISO = `${today.slice(0, 7)}-01`;
  if (found.key === "year") fromISO = `${today.slice(0, 4)}-01-01`;
  return { key: found.key, label: found.label, from: eatStart(fromISO), to: new Date() };
}

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export function isoOrUndefined(v: string | undefined): string | undefined {
  return v && ISO_DATE.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined;
}

/** Escape LIKE wildcards in user search input. */
export function likeTerm(q: string): string {
  return `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

/** "USD 1,200 + TZS 50,000" for amounts in several currencies. */
export function moneyByCurrency(rows: { currency: string; amount: number | string | null }[]): string {
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.currency, (totals.get(r.currency) ?? 0) + Number(r.amount ?? 0));
  const parts = [...totals.entries()].filter(([, v]) => Math.abs(v) > 0.004).map(([c, v]) => formatMoney(v, c));
  return parts.length ? parts.join(" + ") : formatMoney(0, "USD");
}

// ---------- Booking list filters ----------
export interface BookingFilters {
  q?: string;
  status?: BookingStatus;
  kind?: "safari" | "zanzibar_tour";
  from?: string;
  to?: string;
  assigned?: string; // user id or "none"
  customerId?: number; // internal (customer detail page)
}

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s.trim() : undefined;
};

export function parseBookingFilters(sp: SP): BookingFilters {
  const status = first(sp.status);
  const kind = first(sp.kind);
  const assigned = first(sp.assigned);
  return {
    q: first(sp.q)?.slice(0, 100),
    status: (bookingStatusEnum.enumValues as string[]).includes(status ?? "") ? (status as BookingStatus) : undefined,
    kind: kind === "safari" || kind === "zanzibar_tour" ? kind : undefined,
    from: isoOrUndefined(first(sp.from)),
    to: isoOrUndefined(first(sp.to)),
    assigned: assigned === "none" || /^\d+$/.test(assigned ?? "") ? assigned : undefined,
  };
}

export function bookingFiltersToParams(f: BookingFilters): Record<string, string | undefined> {
  return { q: f.q, status: f.status, kind: f.kind, from: f.from, to: f.to, assigned: f.assigned };
}

function bookingWhere(f: BookingFilters): SQL | undefined {
  const conds: (SQL | undefined)[] = [];
  if (f.q) {
    const t = likeTerm(f.q);
    conds.push(
      or(
        ilike(bookings.reference, t),
        ilike(customers.name, t),
        ilike(customers.email, t),
        ilike(customers.phone, t),
        ilike(bookings.packageName, t),
      ),
    );
  }
  if (f.status) conds.push(eq(bookings.status, f.status));
  if (f.kind) conds.push(eq(packages.kind, f.kind));
  if (f.from) conds.push(gte(bookings.travelDate, f.from));
  if (f.to) conds.push(lte(bookings.travelDate, f.to));
  if (f.customerId) conds.push(eq(bookings.customerId, f.customerId));
  if (f.assigned === "none") conds.push(isNull(bookings.assignedTo));
  else if (f.assigned) conds.push(eq(bookings.assignedTo, Number(f.assigned)));
  return conds.length ? and(...conds) : undefined;
}

export const bookingListColumns = {
  id: bookings.id,
  reference: bookings.reference,
  status: bookings.status,
  source: bookings.source,
  packageName: bookings.packageName,
  packageKind: packages.kind,
  bookingType: bookings.bookingType,
  travelDate: bookings.travelDate,
  guests: bookings.guests,
  adults: bookings.adults,
  children: bookings.children,
  estimatedTotal: bookings.estimatedTotal,
  confirmedTotal: bookings.confirmedTotal,
  amountPaid: bookings.amountPaid,
  currency: bookings.currency,
  pickupLocation: bookings.pickupLocation,
  createdAt: bookings.createdAt,
  customerId: customers.id,
  customerName: customers.name,
  customerEmail: customers.email,
  customerPhone: customers.phone,
  assignedName: users.name,
};

export async function listBookings(f: BookingFilters, opts: { page?: number; pageSize?: number } = {}) {
  const where = bookingWhere(f);
  const base = () =>
    db
      .select(bookingListColumns)
      .from(bookings)
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .leftJoin(packages, eq(packages.id, bookings.packageId))
      .leftJoin(users, eq(users.id, bookings.assignedTo))
      .where(where)
      .orderBy(desc(bookings.createdAt), desc(bookings.id));
  if (!opts.pageSize) return { rows: await base().limit(10000), total: -1 };
  const page = opts.page ?? 1;
  const [rows, [{ n }]] = await Promise.all([
    base()
      .limit(opts.pageSize)
      .offset((page - 1) * opts.pageSize),
    db
      .select({ n: count() })
      .from(bookings)
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .leftJoin(packages, eq(packages.id, bookings.packageId))
      .where(where),
  ]);
  return { rows, total: n };
}

export async function listStaffOptions() {
  return db
    .select({ id: users.id, name: users.name, role: users.role, active: users.active })
    .from(users)
    .orderBy(desc(users.active), users.name);
}

/** Converted bookings = reached a paid/confirmed stage. */
export const CONVERTED_STATUSES: BookingStatus[] = ["payment_received", "confirmed", "in_progress", "completed"];
export const PENDING_PAYMENT_STATUSES: BookingStatus[] = ["awaiting_payment", "partially_paid"];

export const sqlNum = (x: SQL | ReturnType<typeof sql>) => sql<number>`coalesce(${x}, 0)::float8`;
