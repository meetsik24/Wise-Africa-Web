import Link from "next/link";
import { RecheckPending } from "@/components/admin/payments/recheck-pending";
import { and, asc, count, eq, gte, inArray, lt, lte, notInArray, sql } from "drizzle-orm";
import { Bell, CalendarCheck, Car, CheckCircle2, Clock, DollarSign, FileText, Mail, Map, Plus, SearchCheck } from "lucide-react";
import { db } from "@/db";
import { bookings, contactMessages, contentPages, customers, notifications, packages, payments, redirects, services, type BookingStatus } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can, visibleNotificationTypes } from "@/lib/permissions";
import { getSettings } from "@/lib/server/common";
import { formatDate } from "@/lib/format";
import { todayISO } from "@/lib/pricing";
import { EmptyState, PageHeader, Panel, StatCard } from "@/components/admin/ui";
import { BookingStatusBadge } from "@/components/admin/status-badges";
import { RevenueChart, StatusDoughnut } from "@/components/admin/ops/charts";
import { BookingTable, TONE_HEX } from "@/components/admin/ops/booking-table";
import { RangeTabs } from "@/components/admin/ops/range-tabs";
import {
  CONVERTED_STATUSES,
  PENDING_PAYMENT_STATUSES,
  addDaysISO,
  listBookings,
  moneyByCurrency,
  resolveRange,
} from "@/components/admin/ops/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

const STATUS_GROUPS: { name: string; statuses: BookingStatus[]; color: string }[] = [
  { name: "Inquiries & review", statuses: ["new_inquiry", "pending_review", "awaiting_customer_confirmation"], color: TONE_HEX.blue },
  { name: "Awaiting payment", statuses: ["awaiting_payment", "partially_paid"], color: TONE_HEX.amber },
  { name: "Paid & confirmed", statuses: ["payment_received", "confirmed", "in_progress"], color: TONE_HEX.green },
  { name: "Completed", statuses: ["completed"], color: TONE_HEX.gray },
  { name: "Cancelled / refunded", statuses: ["cancelled", "refunded"], color: TONE_HEX.red },
];

const paidAt = sql`coalesce(${payments.verifiedAt}, ${payments.createdAt})`;

function pctChange(now: number, before: number) {
  if (before === 0) return now === 0 ? null : "New this period";
  const p = ((now - before) / before) * 100;
  return `${p >= 0 ? "↑" : "↓"} ${Math.abs(p).toFixed(1)}% vs previous period`;
}

export default async function DashboardPage(props: PageProps<"/admin">) {
  const user = await requirePermission("dashboard:view");
  const settings = await getSettings();

  // Scoped SEO / Content dashboard for roles without bookings access (e.g. seo_editor)
  if (!can(user.role, "bookings:view")) {
    const [[{ pkgCount }], [{ svcCount }], [{ contentCount }], [{ redirectCount }]] = await Promise.all([
      db.select({ pkgCount: count() }).from(packages).where(eq(packages.status, "published")),
      db.select({ svcCount: count() }).from(services).where(eq(services.status, "published")),
      db.select({ contentCount: count() }).from(contentPages).where(eq(contentPages.status, "published")),
      db.select({ redirectCount: count() }).from(redirects).where(eq(redirects.active, true)),
    ]);
    return (
      <>
        <PageHeader
          eyebrow="Content & SEO workspace"
          title="Dashboard"
          description={`Welcome back, ${user.name}. Manage tour SEO, blog posts, destination pages, landing pages, services and redirects.`}
          actions={
            <Link href="/admin/content/new" className="btn btn-primary">
              <Plus className="h-4 w-4" /> New content page
            </Link>
          }
        />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard label="Published tours & safaris" value={pkgCount} tone="blue" icon={<Map className="h-4 w-4" />} hint={<Link href="/admin/packages" className="text-ocean-600 hover:underline">Manage catalog →</Link>} />
          <StatCard label="Published services" value={svcCount} tone="teal" icon={<Car className="h-4 w-4" />} hint={<Link href="/admin/services" className="text-ocean-600 hover:underline">Manage services →</Link>} />
          <StatCard label="Published CMS pages" value={contentCount} tone="green" icon={<FileText className="h-4 w-4" />} hint={<Link href="/admin/content" className="text-ocean-600 hover:underline">Blog, destinations & pages →</Link>} />
          <StatCard
            label="Active URL redirects"
            value={redirectCount}
            tone="amber"
            icon={<SearchCheck className="h-4 w-4" />}
            hint={settings.googleSiteVerification ? "Search Console meta tag set" : "Set Search Console in SEO"}
          />
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Panel title="Quick actions">
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/packages/new" className="btn btn-outline">New tour / safari</Link>
              <Link href="/admin/content/new?kind=blog" className="btn btn-outline">New blog post</Link>
              <Link href="/admin/content/new?kind=destination" className="btn btn-outline">New destination page</Link>
              <Link href="/admin/content/new?kind=landing" className="btn btn-outline">New landing page</Link>
              <Link href="/admin/media" className="btn btn-outline">Media Library</Link>
              <Link href="/admin/seo" className="btn btn-outline">SEO &amp; Search Console</Link>
            </div>
          </Panel>
          <Panel title="Indexing & sitemap">
            <p className="text-sm text-slate-600">
              Published tours, categories, services, blog posts, destination pages and landing pages appear automatically in the XML sitemap.
            </p>
            <div className="mt-3 flex flex-wrap gap-3 text-sm">
              <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="font-semibold text-ocean-600 hover:underline">
                View /sitemap.xml ↗
              </a>
              <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="font-semibold text-ocean-600 hover:underline">
                View /robots.txt ↗
              </a>
            </div>
          </Panel>
        </div>
      </>
    );
  }

  const sp = await props.searchParams;
  const range = resolveRange(typeof sp.range === "string" ? sp.range : undefined);
  const prevFrom = new Date(range.from.getTime() - (range.to.getTime() - range.from.getTime()));
  const currency = settings.currency || "USD";
  const today = todayISO();
  const inRange = and(gte(bookings.createdAt, range.from), lte(bookings.createdAt, range.to));

  const [
    [{ total }],
    [{ prevTotal }],
    [{ confirmed }],
    pending,
    revenue,
    [{ prevRevenue }],
    monthly,
    byStatus,
    recent,
    upcoming,
    [{ unread }],
    [{ openMessages }],
  ] = await Promise.all([
    db.select({ total: count() }).from(bookings).where(inRange),
    db
      .select({ prevTotal: count() })
      .from(bookings)
      .where(and(gte(bookings.createdAt, prevFrom), lt(bookings.createdAt, range.from))),
    db
      .select({ confirmed: count() })
      .from(bookings)
      .where(and(inRange, inArray(bookings.status, CONVERTED_STATUSES))),
    db
      .select({
        currency: bookings.currency,
        n: count(),
        amount: sql<number>`coalesce(sum(greatest(coalesce(${bookings.confirmedTotal}, 0) - ${bookings.amountPaid}, 0)), 0)::float8`,
      })
      .from(bookings)
      .where(inArray(bookings.status, PENDING_PAYMENT_STATUSES))
      .groupBy(bookings.currency),
    db
      .select({ currency: payments.currency, amount: sql<number>`coalesce(sum(${payments.amount}), 0)::float8` })
      .from(payments)
      .where(and(eq(payments.status, "completed"), sql`${paidAt} >= ${range.from.toISOString()}::timestamptz`, sql`${paidAt} <= ${range.to.toISOString()}::timestamptz`))
      .groupBy(payments.currency),
    db
      .select({ prevRevenue: sql<number>`coalesce(sum(${payments.amount}), 0)::float8` })
      .from(payments)
      .where(
        and(
          eq(payments.status, "completed"),
          eq(payments.currency, currency),
          sql`${paidAt} >= ${prevFrom.toISOString()}::timestamptz`,
          sql`${paidAt} < ${range.from.toISOString()}::timestamptz`,
        ),
      ),
    db
      .select({
        month: sql<string>`to_char(date_trunc('month', ${paidAt} at time zone 'Africa/Dar_es_Salaam'), 'YYYY-MM')`,
        amount: sql<number>`coalesce(sum(${payments.amount}), 0)::float8`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.status, "completed"),
          eq(payments.currency, currency),
          sql`${paidAt} >= (date_trunc('month', now() at time zone 'Africa/Dar_es_Salaam') - interval '11 months') at time zone 'Africa/Dar_es_Salaam'`,
        ),
      )
      .groupBy(sql`1`),
    db.select({ status: bookings.status, n: count() }).from(bookings).where(inRange).groupBy(bookings.status),
    listBookings({}, { page: 1, pageSize: 8 }),
    db
      .select({
        id: bookings.id,
        reference: bookings.reference,
        packageName: bookings.packageName,
        travelDate: bookings.travelDate,
        guests: bookings.guests,
        status: bookings.status,
        pickupLocation: bookings.pickupLocation,
        customerName: customers.name,
      })
      .from(bookings)
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .where(
        and(
          gte(bookings.travelDate, today),
          lte(bookings.travelDate, addDaysISO(today, 13)),
          notInArray(bookings.status, ["cancelled", "refunded", "completed"]),
        ),
      )
      .orderBy(asc(bookings.travelDate))
      .limit(10),
    db.select({ unread: count() }).from(notifications).where(and(eq(notifications.read, false), inArray(notifications.type, visibleNotificationTypes(user.role)))),
    db.select({ openMessages: count() }).from(contactMessages).where(eq(contactMessages.handled, false)),
  ]);

  const seesRevenue = can(user.role, "payments:view") || can(user.role, "reports:view");
  const revenueMain = revenue.find((r) => r.currency === currency)?.amount ?? 0;
  const pendingCount = pending.reduce((s, r) => s + r.n, 0);

  // Last 12 months, including empty months
  const months: { label: string; amount: number }[] = [];
  const [y, m] = today.split("-").map(Number);
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const key = d.toISOString().slice(0, 7);
    months.push({
      label: d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }),
      amount: monthly.find((r) => r.month === key)?.amount ?? 0,
    });
  }

  const statusData = STATUS_GROUPS.map((g) => ({
    name: g.name,
    color: g.color,
    value: byStatus.filter((s) => g.statuses.includes(s.status)).reduce((a, s) => a + s.n, 0),
  }));

  return (
    <>
      {can(user.role, "payments:view") && <RecheckPending />}
      <PageHeader
        eyebrow="Business overview"
        title="Dashboard"
        description={`Welcome back, ${user.name}. Here's what's happening with your business — ${range.label.toLowerCase()}.`}
        actions={
          <>
            <RangeTabs current={range.key} basePath="/admin" />
            {can(user.role, "bookings:edit") && (
              <Link href="/admin/bookings/new" className="btn btn-primary">
                <Plus className="h-4 w-4" /> New booking
              </Link>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Total bookings"
          value={total}
          tone="blue"
          icon={<CalendarCheck className="h-4 w-4" />}
          hint={pctChange(total, prevTotal) ?? "Created in this period"}
        />
        <StatCard
          label="Confirmed bookings"
          value={confirmed}
          tone="green"
          icon={<CheckCircle2 className="h-4 w-4" />}
          hint={total ? `${Math.round((confirmed / total) * 100)}% of bookings in this period` : "Paid or confirmed"}
        />
        <StatCard
          label="Pending payments"
          value={pendingCount}
          tone="amber"
          icon={<Clock className="h-4 w-4" />}
          hint={
            <Link href="/admin/bookings?status=awaiting_payment" className="text-amber-700 hover:underline">
              {moneyByCurrency(pending)} outstanding
            </Link>
          }
        />
        {seesRevenue && <StatCard
          label="Revenue received"
          value={<span className="text-xl sm:text-2xl">{moneyByCurrency(revenue)}</span>}
          tone="teal"
          icon={<DollarSign className="h-4 w-4" />}
          hint={pctChange(revenueMain, prevRevenue) ?? "Completed payments"}
        />}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.65fr_1fr]">
        {seesRevenue && <Panel title="Revenue overview" description={`Completed payments per month (${currency}, last 12 months)`}>
          <RevenueChart data={months} currency={currency} />
        </Panel>}
        <Panel title="Booking status" description={`Bookings created — ${range.label.toLowerCase()}`}>
          <StatusDoughnut data={statusData} />
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.65fr_1fr]">
        <Panel
          title="Upcoming departures"
          description="Next 14 days"
          actions={
            <Link href="/admin/calendar" className="text-sm font-semibold text-ocean-600 hover:underline">
              Calendar →
            </Link>
          }
        >
          {upcoming.length === 0 ? (
            <EmptyState title="No departures in the next 14 days" />
          ) : (
            <ul className="-my-2 divide-y divide-slate-100">
              {upcoming.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                  <div className="w-24 shrink-0 text-sm font-semibold text-navy-900">
                    {formatDate(b.travelDate, { weekday: "short", day: "2-digit", month: "short", year: undefined })}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/bookings/${b.id}`} className="block truncate text-sm font-medium text-slate-800 hover:underline">
                      {b.packageName}
                    </Link>
                    <div className="truncate text-xs text-slate-500">
                      {b.reference} · {b.customerName} · {b.guests} guest{b.guests === 1 ? "" : "s"}
                      {b.pickupLocation ? ` · ${b.pickupLocation}` : ""}
                    </div>
                  </div>
                  <BookingStatusBadge status={b.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Inbox">
          <div className="grid gap-3">
            <Link href="/admin/notifications?filter=unread" className="flex items-center gap-3 rounded-lg border border-slate-200 p-4 hover:bg-slate-50">
              <span className="rounded-lg bg-amber-50 p-2 text-amber-700 ring-1 ring-amber-200 ring-inset">
                <Bell className="h-4 w-4" />
              </span>
              <span className="flex-1 text-sm text-slate-600">Unread notifications</span>
              <b className="text-xl text-navy-900">{unread}</b>
            </Link>
            {can(user.role, "messages:view") && (
              <Link href="/admin/messages" className="flex items-center gap-3 rounded-lg border border-slate-200 p-4 hover:bg-slate-50">
                <span className="rounded-lg bg-blue-50 p-2 text-blue-700 ring-1 ring-blue-200 ring-inset">
                  <Mail className="h-4 w-4" />
                </span>
                <span className="flex-1 text-sm text-slate-600">Open contact messages</span>
                <b className="text-xl text-navy-900">{openMessages}</b>
              </Link>
            )}
          </div>
          <p className="mt-4 text-xs text-slate-500">
            &ldquo;Confirmed bookings&rdquo; counts bookings that are paid, confirmed, in progress or completed.
          </p>
        </Panel>
      </div>

      <Panel
        className="mt-4"
        title="Recent bookings"
        description="Latest reservations and payment progress"
        actions={
          <Link href="/admin/bookings" className="text-sm font-semibold text-ocean-600 hover:underline">
            View all bookings →
          </Link>
        }
      >
        {recent.rows.length === 0 ? (
          <EmptyState title="No bookings yet">Bookings from the website and staff will appear here.</EmptyState>
        ) : (
          <div className="-m-5">
            <BookingTable rows={recent.rows} />
          </div>
        )}
      </Panel>
    </>
  );
}
