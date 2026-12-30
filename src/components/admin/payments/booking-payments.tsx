import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings, customers, payments } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { getSettings } from "@/lib/server/common";
import { getBaseUrl } from "@/lib/gateway";
import { isLinkOpen, latestAttempt, previewPaymentLink } from "@/lib/gateway/service";
import { Badge, EmptyState, Table } from "@/components/admin/ui";
import { PaymentStatusBadge } from "@/components/admin/status-badges";
import { TestModeBanner } from "./test-mode-banner";
import { CreateLinkForm, ManualPaymentForm } from "./payment-forms";
import { ShareLink } from "./share-link";
import { linkMessage } from "./link-message";

export const PROVIDER_LABEL: Record<string, string> = {
  pesapal: "Pesapal (online)",
  paygrid: "PayGrid (online)",
  selcom: "Selcom",
  cash: "Cash",
  bank: "Bank transfer",
  mobile_money: "Mobile money",
  other: "Other",
};

/** Payments panel for a booking (rendered by OPS on the booking detail page). */
export async function BookingPayments({ bookingId }: { bookingId: number }) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "payments:view")) {
    return <p className="text-sm text-slate-500">You don&apos;t have permission to view payments.</p>;
  }
  const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!b) return null;
  const [c] = await db.select().from(customers).where(eq(customers.id, b.customerId)).limit(1);
  const rows = await db.select().from(payments).where(eq(payments.bookingId, bookingId)).orderBy(desc(payments.createdAt));
  const [preview, settings, baseUrl] = await Promise.all([previewPaymentLink(bookingId), getSettings(), getBaseUrl()]);
  const total = b.confirmedTotal === null ? null : Number(b.confirmedTotal);
  const paid = Number(b.amountPaid);
  const balance = total === null ? null : total - paid;
  const canLink = can(user.role, "payments:create_link");
  const canRecord = can(user.role, "payments:record");

  return (
    <div className="space-y-4">
      <TestModeBanner />
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Confirmed total", total === null ? "Not confirmed" : formatMoney(total, b.currency)],
          ["Paid (verified)", formatMoney(paid, b.currency) || `${b.currency} 0`],
          ["Balance due", balance === null ? "—" : formatMoney(Math.max(0, balance), b.currency) || `${b.currency} 0`],
          ["Open links", preview.openLinks ? formatMoney(preview.openLinks, b.currency) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="mt-0.5 font-semibold text-navy-900">{v}</dd>
          </div>
        ))}
      </dl>

      {(canLink || canRecord) && (
        <div className="flex flex-wrap items-center gap-2">
          {canLink && (
            <CreateLinkForm
              bookingId={b.id}
              canCreate={preview.canCreate}
              reason={preview.reason}
              suggested={preview.suggested}
              currency={b.currency}
              balanceLabel={formatMoney(preview.balance, b.currency) || `${b.currency} 0`}
              depositHint={paid <= 0 && preview.openLinks <= 0 ? `Prefilled with the ${settings.depositPercent}% deposit.` : "Prefilled with the remaining balance."}
              customer={{ name: c?.name ?? "", whatsapp: c?.whatsapp || c?.phone || null, email: c?.email ?? null }}
              bookingRef={b.reference}
              packageName={b.packageName}
            />
          )}
          {canRecord && (
            <ManualPaymentForm
              bookingId={b.id}
              currency={b.currency}
              balanceLabel={balance === null ? "—" : formatMoney(Math.max(0, balance), b.currency) || `${b.currency} 0`}
              disabledReason={total === null ? "Confirm the final price first." : balance !== null && balance <= 0 ? "Nothing left to pay." : undefined}
            />
          )}
          {canLink && !preview.canCreate && preview.reason && <p className="text-xs text-amber-700">{preview.reason}</p>}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState title="No payments yet">Create a payment link or record a manual payment once the final price is confirmed.</EmptyState>
      ) : (
        <Table head={["Date", "Method", "Amount", "Status", "Reference", ""]}>
          {rows.map((p) => {
            const open = isLinkOpen(p);
            const url = p.publicToken ? `${baseUrl}/pay/${p.publicToken}` : null;
            const last = latestAttempt(p);
            const isRefund = p.status === "refunded";
            return (
              <tr key={p.id} className="align-top">
                <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDateTime(p.createdAt)}</td>
                <td className="px-4 py-3">
                  {PROVIDER_LABEL[p.provider] ?? p.provider}
                  {isRefund && <div className="text-xs text-purple-700">Refund</div>}
                </td>
                <td className={`px-4 py-3 font-semibold whitespace-nowrap ${isRefund ? "text-purple-700" : "text-navy-900"}`}>
                  {isRefund ? "−" : ""}
                  {formatMoney(p.amount, p.currency)}
                </td>
                <td className="px-4 py-3">
                  <PaymentStatusBadge status={p.status} />
                  {open && last && <div className="mt-1 text-xs text-slate-500">Last checkout: {last.state.replace("_", " ")}</div>}
                  {p.status === "pending" && p.expiresAt && <div className="mt-1 text-xs text-slate-500">Expires {formatDate(p.expiresAt)}</div>}
                  {!!(p.rawPayload as { mismatch?: unknown } | null)?.mismatch && <Badge tone="red">Review: amount mismatch</Badge>}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {p.providerOrderId ?? p.reference ?? "—"}
                  {p.providerTransId && <div className="font-mono text-[11px] text-slate-400">{p.providerTransId}</div>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col items-start gap-1">
                    {open && url && canLink && (
                      <ShareLink
                        compact
                        url={url}
                        whatsapp={c?.whatsapp || c?.phone || null}
                        email={c?.email ?? null}
                        subject={`WiseAfrica payment link — booking ${b.reference}`}
                        message={linkMessage({
                          customerName: c?.name ?? "",
                          bookingRef: b.reference,
                          packageName: b.packageName,
                          amountLabel: formatMoney(p.amount, p.currency),
                          url,
                          expires: formatDate(p.expiresAt),
                        })}
                      />
                    )}
                    <Link className="text-xs font-semibold text-navy-700 hover:underline" href={`/admin/payments/${p.id}`}>
                      Details →
                    </Link>
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      )}
    </div>
  );
}
