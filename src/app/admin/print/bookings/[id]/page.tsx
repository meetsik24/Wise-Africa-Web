import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { ArrowLeft, Download } from "lucide-react";
import { db } from "@/db";
import { bookings, customers, packages } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/server/common";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/pricing";
import { BOOKING_STATUS_LABEL } from "@/lib/booking-status";
import { KIND_LABEL } from "@/components/admin/ops/booking-table";
import { balanceDue, hasConfirmedPrice } from "@/components/admin/ops/booking-rules";
import { PrintButton } from "@/components/admin/print-button";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/admin/print/bookings/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  return { title: `Booking order #${id}`, robots: { index: false, follow: false, nocache: true } };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[150px_1fr] gap-3 border-b border-slate-200 py-2 text-sm last:border-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{children}</dd>
    </div>
  );
}

/** Printable booking order (customer order form). Staff print it or save it as PDF from the browser dialog. */
export default async function PrintBookingPage(props: PageProps<"/admin/print/bookings/[id]">) {
  await requirePermission("bookings:view");
  const { id: idParam } = await props.params;
  const sp = await props.searchParams;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const [[row], settings] = await Promise.all([
    db
      .select({ b: bookings, c: customers, kind: packages.kind, durationLabel: packages.durationLabel })
      .from(bookings)
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .leftJoin(packages, eq(packages.id, bookings.packageId))
      .where(eq(bookings.id, id))
      .limit(1),
    getSettings(),
  ]);
  if (!row) notFound();
  const { b, c } = row;
  const confirmed = hasConfirmedPrice(b);
  const balance = balanceDue(b);
  const deposit = confirmed && settings.depositPercent ? (Number(b.confirmedTotal) * settings.depositPercent) / 100 : null;

  return (
    <div className="min-h-screen bg-slate-100 py-8 print:bg-white print:py-0">
      <style>{`@page { size: A4; margin: 14mm; } @media print { html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>

      <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-4 print:hidden">
        <Link href={`/admin/bookings/${b.id}`} className="btn btn-outline">
          <ArrowLeft className="h-4 w-4" /> Back to booking
        </Link>
        <div className="flex gap-2">
          <a href={`/admin/bookings/${b.id}/pdf`} download className="btn btn-outline">
            <Download className="h-4 w-4" /> Download PDF
          </a>
          <PrintButton autoPrint={sp.auto === "1"} />
        </div>
      </div>

      <article className="mx-auto max-w-[210mm] bg-white p-10 text-slate-900 shadow-sm print:max-w-none print:p-0 print:shadow-none">
        {/* Letterhead */}
        <header className="flex items-start justify-between gap-6 border-b-2 border-navy-900 pb-5">
          <div className="flex items-center gap-3">
            <Image src="/brand/logo-mark.png" alt="" width={56} height={56} className="h-14 w-14 object-contain" />
            <div>
              <div className="text-xl font-extrabold text-navy-900">{settings.companyName}</div>
              <div className="text-xs text-slate-600">{settings.tagline}</div>
            </div>
          </div>
          <div className="text-right text-xs leading-5 text-slate-600">
            {settings.address && <div>{settings.address}</div>}
            {settings.phone && <div>Tel: {settings.phone}</div>}
            {settings.whatsapp && settings.whatsapp !== settings.phone && <div>WhatsApp: {settings.whatsapp}</div>}
            {(settings.salesEmail || settings.email) && <div>{settings.salesEmail || settings.email}</div>}
          </div>
        </header>

        <div className="mt-6 flex items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">Booking Order</h1>
            <p className="mt-1 text-sm text-slate-600">Issued {formatDateTime(new Date())}</p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">Reference</div>
            <div className="font-mono text-lg font-bold text-navy-900">{b.reference}</div>
            <div className="mt-1 inline-block rounded-full border border-slate-300 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {BOOKING_STATUS_LABEL[b.status]}
            </div>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-8">
          <section>
            <h2 className="mb-2 text-xs font-bold tracking-wider text-navy-700 uppercase">Customer</h2>
            <dl>
              <Field label="Name">{c.name}</Field>
              {c.country && <Field label="Country">{c.country}</Field>}
              {c.email && <Field label="Email">{c.email}</Field>}
              {c.phone && <Field label="Phone">{c.phone}</Field>}
              {c.whatsapp && c.whatsapp !== c.phone && <Field label="WhatsApp">{c.whatsapp}</Field>}
            </dl>
          </section>
          <section>
            <h2 className="mb-2 text-xs font-bold tracking-wider text-navy-700 uppercase">Trip</h2>
            <dl>
              <Field label="Travel date">{formatDate(b.travelDate, { weekday: "long" })}</Field>
              <Field label="Guests">
                {b.guests} ({b.adults} adult{b.adults === 1 ? "" : "s"}
                {b.children ? `, ${b.children} child${b.children === 1 ? "" : "ren"}` : ""})
              </Field>
              <Field label="Tour type">{b.bookingType === "private" ? "Private" : "Shared"}</Field>
              <Field label="Pickup">{b.pickupLocation || "—"}</Field>
            </dl>
          </section>
        </div>

        <section className="mt-8">
          <h2 className="mb-2 text-xs font-bold tracking-wider text-navy-700 uppercase">Order</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-navy-900 text-left text-white">
                <th className="px-3 py-2 font-semibold">Description</th>
                <th className="px-3 py-2 text-right font-semibold">Unit price</th>
                <th className="px-3 py-2 text-right font-semibold">Qty</th>
                <th className="px-3 py-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-200 align-top">
                <td className="px-3 py-3">
                  <div className="font-semibold">{b.packageName}</div>
                  <div className="text-xs text-slate-500">
                    {[row.kind ? KIND_LABEL[row.kind] : null, row.durationLabel, b.bookingType === "private" ? "Private" : "Shared"]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap">
                  {b.unitPrice ? (
                    <>
                      {formatMoney(b.unitPrice, b.currency)}
                      <div className="text-xs text-slate-500">{b.priceBasis === "per_group" ? "per group" : "per person"}</div>
                    </>
                  ) : (
                    "On request"
                  )}
                </td>
                <td className="px-3 py-3 text-right">{b.priceBasis === "per_group" ? 1 : b.guests}</td>
                <td className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                  {b.estimatedTotal ? formatMoney(b.estimatedTotal, b.currency) : "On request"}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="mt-4 ml-auto w-72 text-sm">
            <div className="flex justify-between py-1">
              <span className="text-slate-600">Estimated total</span>
              <span>{b.estimatedTotal ? formatMoney(b.estimatedTotal, b.currency) : "On request"}</span>
            </div>
            <div className="flex justify-between border-t-2 border-navy-900 py-2 text-base font-bold text-navy-900">
              <span>Confirmed total</span>
              <span>{confirmed ? formatMoney(b.confirmedTotal, b.currency) : "To be confirmed"}</span>
            </div>
            {deposit !== null && (
              <div className="flex justify-between py-1">
                <span className="text-slate-600">Deposit ({settings.depositPercent}%)</span>
                <span>{formatMoney(deposit, b.currency)}</span>
              </div>
            )}
            <div className="flex justify-between py-1">
              <span className="text-slate-600">Amount paid</span>
              <span>{formatMoney(b.amountPaid, b.currency)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 py-1 font-semibold">
              <span>Balance due</span>
              <span>{balance === null ? "—" : formatMoney(balance, b.currency)}</span>
            </div>
          </div>
          {!confirmed && (
            <p className="mt-3 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
              The estimate is indicative. {settings.companyName} confirms the final price before payment.
            </p>
          )}
        </section>

        {b.specialRequests && (
          <section className="mt-8">
            <h2 className="mb-2 text-xs font-bold tracking-wider text-navy-700 uppercase">Customer requests</h2>
            <p className="text-sm whitespace-pre-wrap text-slate-800">{b.specialRequests}</p>
          </section>
        )}

        {(settings.paymentTerms || settings.bookingTerms || settings.cancellationPolicy) && (
          <section className="mt-8 space-y-3 border-t border-slate-200 pt-5 text-xs leading-5 text-slate-600 print:break-inside-avoid">
            {settings.paymentTerms && (
              <div>
                <h3 className="font-bold text-slate-800">Payment terms</h3>
                <p className="whitespace-pre-wrap">{settings.paymentTerms}</p>
              </div>
            )}
            {settings.bookingTerms && (
              <div>
                <h3 className="font-bold text-slate-800">Booking terms</h3>
                <p className="whitespace-pre-wrap">{settings.bookingTerms}</p>
              </div>
            )}
            {settings.cancellationPolicy && (
              <div>
                <h3 className="font-bold text-slate-800">Cancellation policy</h3>
                <p className="whitespace-pre-wrap">{settings.cancellationPolicy}</p>
              </div>
            )}
          </section>
        )}

        <section className="mt-12 grid grid-cols-2 gap-12 text-xs text-slate-600 print:break-inside-avoid">
          <div>
            <div className="h-10 border-b border-slate-400" />
            <div className="mt-1">Customer signature &amp; date</div>
          </div>
          <div>
            <div className="h-10 border-b border-slate-400" />
            <div className="mt-1">For {settings.companyName}</div>
          </div>
        </section>

        <footer className="mt-10 border-t border-slate-200 pt-3 text-center text-[11px] text-slate-500">
          Thank you for booking with {settings.companyName}.
        </footer>
      </article>
    </div>
  );
}
