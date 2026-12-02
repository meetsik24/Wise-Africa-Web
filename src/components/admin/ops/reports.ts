import "server-only";
import { and, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, categories, packageCategories, packages, payments } from "@/db/schema";
import { todayISO } from "@/lib/pricing";
import { CONVERTED_STATUSES, addDaysISO, eatStart, isoOrUndefined } from "./queries";

export interface ReportRange {
  from: string; // YYYY-MM-DD inclusive
  to: string; // YYYY-MM-DD inclusive
}

export function parseReportRange(sp: Record<string, string | string[] | undefined>): ReportRange {
  const today = todayISO();
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  let from = isoOrUndefined(one(sp.from)) ?? `${today.slice(0, 4)}-01-01`;
  let to = isoOrUndefined(one(sp.to)) ?? today;
  if (from > to) [from, to] = [to, from];
  return { from, to };
}

const paidAt = sql`coalesce(${payments.verifiedAt}, ${payments.createdAt})`;
const num = (x: ReturnType<typeof sql>) => sql<number>`coalesce(${x}, 0)::float8`;

export async function getReports(r: ReportRange) {
  const start = eatStart(r.from);
  const end = eatStart(addDaysISO(r.to, 1));
  const paidInRange = and(eq(payments.status, "completed"), sql`${paidAt} >= ${start.toISOString()}::timestamptz`, sql`${paidAt} < ${end.toISOString()}::timestamptz`);
  const createdInRange = and(gte(bookings.createdAt, start), lt(bookings.createdAt, end));
  const converted = sql<number>`count(*) filter (where ${inArray(bookings.status, CONVERTED_STATUSES)})::int`;

  const [byMonth, byPackage, byKind, byCategory, byStatus, bySource] = await Promise.all([
    db
      .select({
        month: sql<string>`to_char(date_trunc('month', ${paidAt} at time zone 'Africa/Dar_es_Salaam'), 'YYYY-MM')`,
        currency: payments.currency,
        amount: num(sql`sum(${payments.amount})`),
        payments: count(),
      })
      .from(payments)
      .where(paidInRange)
      .groupBy(sql`1`, payments.currency)
      .orderBy(sql`1`),
    db
      .select({
        packageName: bookings.packageName,
        currency: payments.currency,
        amount: num(sql`sum(${payments.amount})`),
        bookings: sql<number>`count(distinct ${bookings.id})::int`,
      })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .where(paidInRange)
      .groupBy(bookings.packageName, payments.currency)
      .orderBy(desc(sql`3`)),
    db
      .select({
        kind: sql<string>`coalesce(${packages.kind}::text, 'other')`,
        currency: payments.currency,
        amount: num(sql`sum(${payments.amount})`),
        bookings: sql<number>`count(distinct ${bookings.id})::int`,
      })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .leftJoin(packages, eq(packages.id, bookings.packageId))
      .where(paidInRange)
      .groupBy(sql`1`, payments.currency)
      .orderBy(desc(sql`3`)),
    db
      .select({
        category: categories.name,
        kind: categories.kind,
        currency: payments.currency,
        amount: num(sql`sum(${payments.amount})`),
        bookings: sql<number>`count(distinct ${bookings.id})::int`,
      })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .innerJoin(packageCategories, eq(packageCategories.packageId, bookings.packageId))
      .innerJoin(categories, eq(categories.id, packageCategories.categoryId))
      .where(paidInRange)
      .groupBy(categories.name, categories.kind, payments.currency)
      .orderBy(desc(sql`4`)),
    db.select({ status: bookings.status, n: count() }).from(bookings).where(createdInRange).groupBy(bookings.status),
    db
      .select({ source: bookings.source, n: count(), converted })
      .from(bookings)
      .where(createdInRange)
      .groupBy(bookings.source),
  ]);

  const total = bySource.reduce((s, r) => s + r.n, 0);
  const conv = bySource.reduce((s, r) => s + r.converted, 0);
  const cancelled = byStatus.filter((s) => s.status === "cancelled" || s.status === "refunded").reduce((a, s) => a + s.n, 0);
  return {
    byMonth,
    byPackage,
    byKind,
    byCategory,
    byStatus,
    bySource,
    conversion: { total, converted: conv, cancelled, rate: total ? conv / total : 0 },
  };
}

export type Reports = Awaited<ReturnType<typeof getReports>>;
