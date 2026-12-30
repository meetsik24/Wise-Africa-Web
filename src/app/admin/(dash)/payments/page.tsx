import Link from "next/link";
import { RecheckPending } from "@/components/admin/payments/recheck-pending";
import { and, count, desc, eq, gte, ilike, lt, or, sql, type SQL } from "drizzle-orm";
import { ArrowDownLeft, Clock, RotateCcw } from "lucide-react";
import { db } from "@/db";
import { bookings, customers, paymentProviderEnum, paymentStatusEnum, payments } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDateTime, formatMoney } from "@/lib/format";
import { gatewayLabel } from "@/lib/gateway";
import { EmptyState, PageHeader, Pagination, Panel, StatCard, Table, param, parsePage } from "@/components/admin/ui";
import { PaymentStatusBadge } from "@/components/admin/status-badges";
import { TestModeBanner } from "@/components/admin/payments/test-mode-banner";
import { PROVIDER_LABEL } from "@/components/admin/payments/booking-payments";

const PAGE_SIZE = 25;

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  await requirePermission("payments:view");
  const sp = await searchParams;
  const q = param(sp.q)?.slice(0, 100);
  const provider = param(sp.provider);
  const status = param(sp.status);
  const from = param(sp.from);
  const to = param(sp.to);
  const page = parsePage(sp.page);

  const where: SQL[] = [];
  if (provider && (paymentProviderEnum.enumValues as string[]).includes(provider)) where.push(eq(payments.provider, provider as (typeof paymentProviderEnum.enumValues)[number]));
  if (status && (paymentStatusEnum.enumValues as string[]).includes(status)) where.push(eq(payments.status, status as (typeof paymentStatusEnum.enumValues)[number]));
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) where.push(gte(payments.createdAt, new Date(`${from}T00:00:00+03:00`)));
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) where.push(lt(payments.createdAt, new Date(new Date(`${to}T00:00:00+03:00`).getTime() + 86400_000)));
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    where.push(
      or(
        ilike(bookings.reference, like),
        ilike(customers.name, like),
        ilike(customers.email, like),
        ilike(payments.providerOrderId, like),
        ilike(payments.providerTransId, like),
        ilike(payments.reference, like),
      )!,
    );
  }
  const cond = where.length ? and(...where) : undefined;

  const base = () => db.select().from(payments).innerJoin(bookings, eq(bookings.id, payments.bookingId)).innerJoin(customers, eq(customers.id, bookings.customerId)).$dynamic();
  const [rows, [{ n }], [totals]] = await Promise.all([
    base()
      .where(cond)
      .orderBy(desc(payments.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(payments).innerJoin(bookings, eq(bookings.id, payments.bookingId)).innerJoin(customers, eq(customers.id, bookings.customerId)).where(cond),
    db
      .select({
        received: sql<string>`coalesce(sum(${payments.amount}) filter (where ${payments.status} = 'completed'), 0)`,
        receivedN: sql<number>`count(*) filter (where ${payments.status} = 'completed')`,
        pending: sql<string>`coalesce(sum(${payments.amount}) filter (where ${payments.status} = 'pending' and (${payments.expiresAt} is null or ${payments.expiresAt} > now())), 0)`,
        pendingN: sql<number>`count(*) filter (where ${payments.status} = 'pending' and (${payments.expiresAt} is null or ${payments.expiresAt} > now()))`,
        refunded: sql<string>`coalesce(sum(${payments.amount}) filter (where ${payments.status} = 'refunded'), 0)`,
        refundedN: sql<number>`count(*) filter (where ${payments.status} = 'refunded')`,
        currencies: sql<number>`count(distinct ${payments.currency})`,
      })
      .from(payments)
      .innerJoin(bookings, eq(bookings.id, payments.bookingId))
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .where(cond),
  ]);
  const cur = totals.currencies > 1 ? "" : (rows[0]?.payments.currency ?? "USD");
  const money = (v: string) => (cur ? formatMoney(v, cur) || `${cur} 0` : Number(v).toLocaleString("en-US"));
  const params = { q, provider, status, from, to };

  return (
    <div className="space-y-6">
      <RecheckPending />
      <PageHeader eyebrow="Finance" title="Payments" description={`Online payments via ${gatewayLabel()}, manual payments and refunds. Only gateway-verified or staff-recorded payments count as received.`} />
      <TestModeBanner />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Received" value={money(totals.received)} hint={`${totals.receivedN} payment(s)${totals.currencies > 1 ? " · mixed currencies" : ""}`} tone="green" icon={<ArrowDownLeft className="h-4 w-4" />} />
        <StatCard label="Pending (open links)" value={money(totals.pending)} hint={`${totals.pendingN} link(s)`} tone="amber" icon={<Clock className="h-4 w-4" />} />
        <StatCard label="Refunded" value={money(totals.refunded)} hint={`${totals.refundedN} refund(s)`} tone="purple" icon={<RotateCcw className="h-4 w-4" />} />
      </div>

      <Panel>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6" role="search">
          <input name="q" defaultValue={q} placeholder="Booking ref, customer, order / transaction id" className="input lg:col-span-2" aria-label="Search" />
          <select name="provider" defaultValue={provider ?? ""} className="input" aria-label="Provider">
            <option value="">All methods</option>
            {paymentProviderEnum.enumValues.map((p) => (
              <option key={p} value={p}>
                {PROVIDER_LABEL[p] ?? p}
              </option>
            ))}
          </select>
          <select name="status" defaultValue={status ?? ""} className="input" aria-label="Status">
            <option value="">All statuses</option>
            {paymentStatusEnum.enumValues.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
          <input type="date" name="from" defaultValue={from} className="input" aria-label="From date" />
          <div className="flex gap-2">
            <input type="date" name="to" defaultValue={to} className="input" aria-label="To date" />
            <button className="btn btn-primary">Filter</button>
          </div>
        </form>
      </Panel>

      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-6">
            <EmptyState title="No payments found">Payments appear here when a payment link is created or a manual payment is recorded on a booking.</EmptyState>
          </div>
        ) : (
          <Table head={["Created", "Booking", "Customer", "Method", "Amount", "Status", "Order / ref", ""]}>
            {rows.map(({ payments: p, bookings: b, customers: c }) => (
              <tr key={p.id}>
                <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDateTime(p.createdAt)}</td>
                <td className="px-4 py-3">
                  <Link className="font-semibold text-navy-700 hover:underline" href={`/admin/bookings/${b.id}`}>
                    {b.reference}
                  </Link>
                  <div className="max-w-48 truncate text-xs text-slate-500">{b.packageName}</div>
                </td>
                <td className="px-4 py-3">{c.name}</td>
                <td className="px-4 py-3">{PROVIDER_LABEL[p.provider] ?? p.provider}</td>
                <td className={`px-4 py-3 font-semibold whitespace-nowrap ${p.status === "refunded" ? "text-purple-700" : "text-navy-900"}`}>
                  {p.status === "refunded" ? "−" : ""}
                  {formatMoney(p.amount, p.currency)}
                </td>
                <td className="px-4 py-3">
                  <PaymentStatusBadge status={p.status} />
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">{p.providerOrderId ?? p.reference ?? "—"}</td>
                <td className="px-4 py-3 text-right">
                  <Link className="text-xs font-semibold text-navy-700 hover:underline" href={`/admin/payments/${p.id}`}>
                    Details →
                  </Link>
                </td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={n} basePath="/admin/payments" params={params} />
      </div>
    </div>
  );
}
