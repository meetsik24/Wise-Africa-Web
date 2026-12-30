import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, bookings, customers, payments, users, webhookEvents } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { getBaseUrl, isOnlineProvider, providerName } from "@/lib/gateway";
import { attemptsOf, isLinkOpen, rawObj, refundsFor } from "@/lib/gateway/service";
import { Badge, PageHeader, Panel, Table } from "@/components/admin/ui";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/admin/status-badges";
import { TestModeBanner } from "@/components/admin/payments/test-mode-banner";
import { PROVIDER_LABEL } from "@/components/admin/payments/booking-payments";
import { InlineAction, RefundForm } from "@/components/admin/payments/payment-forms";
import { CopyButton, ShareLink } from "@/components/admin/payments/share-link";
import { linkMessage } from "@/components/admin/payments/link-message";
import { toCents } from "@/lib/gateway/util";

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-1.5 text-sm">
      <dt className="text-slate-500">{k}</dt>
      <dd className="col-span-2 break-all text-navy-900">{children ?? "—"}</dd>
    </div>
  );
}

export default async function PaymentDetailPage({ params }: PageProps<"/admin/payments/[id]">) {
  const user = await requirePermission("payments:view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [row] = await db
    .select()
    .from(payments)
    .innerJoin(bookings, eq(bookings.id, payments.bookingId))
    .innerJoin(customers, eq(customers.id, bookings.customerId))
    .where(eq(payments.id, id))
    .limit(1);
  if (!row) notFound();
  const { payments: p, bookings: b, customers: c } = row;
  const raw = rawObj(p);
  const attempts = attemptsOf(p);
  const refundOf = typeof raw.refund_of === "string" ? Number(raw.refund_of) : null;
  const refunds = p.status === "completed" ? await refundsFor(p.id) : [];
  const refundedC = refunds.reduce((s, r) => s + toCents(r.amount), 0);
  const refundableC = toCents(p.amount) - refundedC;
  const providerIds = attempts.map((a) => a.provider_payment_id).filter((x): x is string => !!x);
  const events = p.providerOrderId
    ? await db
        .select()
        .from(webhookEvents)
        .where(
          and(
            eq(webhookEvents.provider, p.provider),
            or(
              like(webhookEvents.orderId, `${p.providerOrderId}%`),
              providerIds.length ? inArray(webhookEvents.orderId, providerIds) : undefined,
              providerIds.length ? sql`${webhookEvents.payload}->>'transaction_id' in (${sql.join(providerIds.map((x) => sql`${x}`), sql`, `)})` : undefined,
            ),
          ),
        )
        .orderBy(desc(webhookEvents.id))
        .limit(50)
    : [];
  const history = await db
    .select({ a: auditLogs, name: users.name })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.userId))
    .where(and(eq(auditLogs.entity, "payment"), eq(auditLogs.entityId, String(p.id))))
    .orderBy(desc(auditLogs.createdAt))
    .limit(50);
  const [creator] = p.createdBy ? await db.select({ name: users.name }).from(users).where(eq(users.id, p.createdBy)).limit(1) : [];

  const isGateway = isOnlineProvider(p.provider) && !!p.providerOrderId;
  const open = isGateway && isLinkOpen(p);
  const url = p.publicToken ? `${await getBaseUrl()}/pay/${p.publicToken}` : null;
  const mismatch = raw.mismatch as { reported?: { amount?: unknown; currency?: unknown } } | undefined;
  const dupes = attempts.filter((a) => a.duplicate_flagged);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Payment #${p.id}`}
        title={`${p.status === "refunded" ? "Refund " : ""}${formatMoney(p.amount, p.currency)} · ${PROVIDER_LABEL[p.provider] ?? p.provider}`}
        description={`Booking ${b.reference} — ${b.packageName}`}
        actions={
          <Link href="/admin/payments" className="btn btn-outline">
            ← All payments
          </Link>
        }
      />
      <TestModeBanner />
      {mismatch && !p.appliedAt && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <strong>Amount mismatch — not applied.</strong> {providerName(p.provider)} reported {String(mismatch.reported?.currency ?? "?")} {String(mismatch.reported?.amount ?? "?")}, expected{" "}
          {formatMoney(p.amount, p.currency)}. Check the {providerName(p.provider)} dashboard and contact the customer; record a manual payment if appropriate.
        </div>
      )}
      {dupes.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <strong>Duplicate charge.</strong> {dupes.map((d) => d.reference).join(", ")} was also paid but not counted. Refund it in the {providerName(p.provider)} dashboard.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Details" className="lg:col-span-2">
          <dl className="divide-y divide-slate-100">
            <Row k="Status">
              <PaymentStatusBadge status={p.status} /> {p.appliedAt && <Badge tone="green">Applied to booking</Badge>}
            </Row>
            <Row k="Amount">{formatMoney(p.amount, p.currency)}</Row>
            <Row k="Method / provider">{PROVIDER_LABEL[p.provider] ?? p.provider}{p.channel ? ` · ${p.channel}` : ""}</Row>
            <Row k="Booking">
              <Link className="font-semibold text-navy-700 hover:underline" href={`/admin/bookings/${b.id}`}>
                {b.reference}
              </Link>{" "}
              <BookingStatusBadge status={b.status} />
              <div className="text-xs text-slate-500">
                Paid {formatMoney(b.amountPaid, b.currency) || `${b.currency} 0`} of {b.confirmedTotal ? formatMoney(b.confirmedTotal, b.currency) : "unconfirmed total"}
              </div>
            </Row>
            <Row k="Customer">
              {c.name}
              <div className="text-xs text-slate-500">{[c.email, c.phone || c.whatsapp, c.country].filter(Boolean).join(" · ")}</div>
            </Row>
            {refundOf && (
              <Row k="Refund of">
                <Link className="text-navy-700 hover:underline" href={`/admin/payments/${refundOf}`}>
                  Payment #{refundOf}
                </Link>
              </Row>
            )}
            <Row k="Link reference">{p.providerOrderId}</Row>
            <Row k={`${providerName(p.provider)} payment id`}>{p.providerTransId && <span className="font-mono text-xs">{p.providerTransId}</span>}</Row>
            <Row k="Provider reference">{p.providerReference}</Row>
            <Row k="Manual reference">{p.reference}</Row>
            <Row k="Notes">{p.notes}</Row>
            <Row k="Created">{`${formatDateTime(p.createdAt)}${creator ? ` by ${creator.name}` : ""}`}</Row>
            <Row k="Link expires">{p.expiresAt ? formatDateTime(p.expiresAt) : null}</Row>
            <Row k={isOnlineProvider(p.provider) ? "Verified (server-to-server)" : "Received on"}>{p.verifiedAt ? formatDateTime(p.verifiedAt) : null}</Row>
            <Row k="Applied to booking">{p.appliedAt ? formatDateTime(p.appliedAt) : null}</Row>
          </dl>
        </Panel>

        <Panel title="Actions">
          <div className="space-y-4">
            {open && url && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase">Customer link</p>
                <div className="rounded bg-slate-50 p-2 text-xs break-all">{url}</div>
                <ShareLink
                  url={url}
                  whatsapp={c.whatsapp || c.phone}
                  email={c.email}
                  subject={`WiseAfrica payment link — booking ${b.reference}`}
                  message={linkMessage({ customerName: c.name, bookingRef: b.reference, packageName: b.packageName, amountLabel: formatMoney(p.amount, p.currency), url, expires: formatDate(p.expiresAt) })}
                />
              </div>
            )}
            {!open && url && p.status === "pending" && <CopyButton text={url} />}
            {isGateway && !p.appliedAt && p.status !== "refunded" && <InlineAction kind="reconcile" paymentId={p.id} />}
            {isGateway && p.status === "pending" && can(user.role, "payments:create_link") && (
              <InlineAction kind="cancel" paymentId={p.id} confirm="Cancel this payment link? The customer will no longer be able to pay with it." />
            )}
            {p.status === "completed" && p.appliedAt && can(user.role, "payments:refund") && refundableC > 0 && (
              <RefundForm paymentId={p.id} currency={p.currency} maxAmount={refundableC / 100} maxLabel={formatMoney(refundableC / 100, p.currency)} />
            )}
            {refunds.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">Refunds</p>
                <ul className="mt-1 space-y-1 text-sm">
                  {refunds.map((r) => (
                    <li key={r.id}>
                      <Link className="text-purple-700 hover:underline" href={`/admin/payments/${r.id}`}>
                        −{formatMoney(r.amount, r.currency)}
                      </Link>{" "}
                      <span className="text-xs text-slate-500">{formatDate(r.verifiedAt)} · {r.notes}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Panel>
      </div>

      {attempts.length > 0 && (
        <Panel title="Checkout attempts" description={`Each new payment started by the customer at ${providerName(p.provider)}.`}>
          <Table head={["#", "Reference", "Method", "State", `${providerName(p.provider)} id`, "Created", "Last checked"]}>
            {attempts.map((a) => (
              <tr key={a.n}>
                <td className="px-4 py-2">{a.n}</td>
                <td className="px-4 py-2 font-mono text-xs">{a.reference}</td>
                <td className="px-4 py-2">{a.method}</td>
                <td className="px-4 py-2">
                  <Badge tone={a.state === "completed" ? "green" : a.state === "pending" || a.state === "creating" ? "amber" : "gray"}>{a.state.replace("_", " ")}</Badge>
                  {a.error && <div className="text-xs text-red-600">{a.error}</div>}
                </td>
                <td className="px-4 py-2 font-mono text-[11px]">{a.provider_payment_id ?? "—"}</td>
                <td className="px-4 py-2 text-xs whitespace-nowrap">{formatDateTime(a.created_at)}</td>
                <td className="px-4 py-2 text-xs whitespace-nowrap">{a.last_checked_at ? formatDateTime(a.last_checked_at) : "—"}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}

      {isGateway && (
        <Panel title="Webhook events" description={`Every delivery is logged. Payload status is never trusted — ${providerName(p.provider)} is re-queried before anything is applied.`}>
          {events.length === 0 ? (
            <p className="text-sm text-slate-500">No webhooks received for this link yet.</p>
          ) : (
            <div className="space-y-3">
              {events.map((e) => (
                <details key={e.id} className="rounded-lg border border-slate-200">
                  <summary className="cursor-pointer px-3 py-2 text-sm">
                    <span className="font-mono text-xs text-slate-500">#{e.id}</span> {formatDateTime(e.createdAt)} ·{" "}
                    <strong>{String((e.payload as { event?: string } | null)?.event ?? "event")}</strong> · <span className="text-slate-600">{e.result ?? "processing"}</span>
                  </summary>
                  <pre className="max-h-80 overflow-auto bg-slate-50 p-3 text-xs">{JSON.stringify({ headers: e.headers, payload: e.payload }, null, 2)}</pre>
                </details>
              ))}
            </div>
          )}
        </Panel>
      )}

      <Panel title="Raw payload">
        <pre className="max-h-[32rem] overflow-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100">{JSON.stringify(p.rawPayload ?? null, null, 2)}</pre>
      </Panel>

      <Panel title="Audit trail">
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">No audit entries.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {history.map(({ a, name }) => (
              <li key={a.id} className="flex flex-wrap gap-x-2">
                <span className="text-xs whitespace-nowrap text-slate-500">{formatDateTime(a.createdAt)}</span>
                <span className="font-semibold">{a.action}</span>
                <span className="text-slate-600">by {name ?? "system"}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
