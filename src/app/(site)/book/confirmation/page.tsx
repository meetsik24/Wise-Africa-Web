import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import { CheckCircle2, CreditCard, Mail, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import { formatMoney } from "@/lib/pricing";
import { formatDate, whatsappLink } from "@/lib/format";
import { getSettingsCached } from "@/components/site/data";
import { LAST_BOOKING_COOKIE, firstParam } from "@/components/site/site-utils";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";

export const metadata: Metadata = {
  title: "Booking request received",
  robots: { index: false, follow: false },
};

export default async function ConfirmationPage({ searchParams }: PageProps<"/book/confirmation">) {
  const sp = await searchParams;
  const ref = firstParam(sp.ref)?.trim().toUpperCase() ?? null;
  const validRef = ref && /^WA-\d{4}-\d{4,}$/.test(ref) ? ref : null;
  const jar = await cookies();
  const settings = await getSettingsCached();

  // Details are only shown to the browser that submitted the request: its cookie holds the booking's
  // random token. References are sequential, so a reference alone never reveals booking details.
  const token = jar.get(LAST_BOOKING_COOKIE)?.value;
  const booking = validRef && token && /^[\w-]{43}$/.test(token)
    ? (
        await db
          .select({
            reference: bookings.reference,
            packageName: bookings.packageName,
            bookingType: bookings.bookingType,
            travelDate: bookings.travelDate,
            adults: bookings.adults,
            children: bookings.children,
            estimatedTotal: bookings.estimatedTotal,
            currency: bookings.currency,
          })
          .from(bookings)
          .where(and(eq(bookings.reference, validRef), eq(bookings.viewToken, token)))
          .limit(1)
      )[0]
    : undefined;

  const wa = whatsappLink(
    settings.whatsapp,
    validRef ? `Hello WiseAfrica, about my booking request ${validRef}.` : "Hello WiseAfrica, about my booking request.",
  );

  return (
    <div className="bg-sand-50">
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-3xl font-extrabold text-navy-900 sm:text-4xl">Thanks, we have your request</h1>
          <p className="mt-3 text-slate-600">
            Your booking request has been sent to the WiseAfrica team. This is not yet a confirmed booking and no payment
            has been taken.
          </p>

          {validRef && (
            <div className="mt-6 rounded-2xl bg-navy-900 p-5 text-white">
              <p className="text-xs font-semibold tracking-wider text-navy-100 uppercase">Your booking reference</p>
              <p className="mt-1 font-display text-3xl font-extrabold tracking-wide text-gold-500">{validRef}</p>
              <p className="mt-1 text-sm text-navy-100">Please quote it whenever you contact us.</p>
            </div>
          )}

          {booking && (
            <dl className="mt-6 grid gap-4 rounded-2xl border border-slate-200 p-5 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold text-slate-500 uppercase">Tour / safari</dt>
                <dd className="mt-0.5 font-semibold text-navy-900">{booking.packageName}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-slate-500 uppercase">Booking type</dt>
                <dd className="mt-0.5 text-slate-800 capitalize">{booking.bookingType}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-slate-500 uppercase">Travel date</dt>
                <dd className="mt-0.5 text-slate-800">{formatDate(booking.travelDate)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-slate-500 uppercase">Guests</dt>
                <dd className="mt-0.5 text-slate-800">
                  {booking.adults} adult{booking.adults === 1 ? "" : "s"}
                  {booking.children ? `, ${booking.children} child${booking.children === 1 ? "" : "ren"}` : ""}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-slate-500 uppercase">
                  {booking.estimatedTotal ? "Estimated total (not final)" : "Price"}
                </dt>
                <dd className="mt-0.5 text-xl font-bold text-navy-900">
                  {booking.estimatedTotal ? formatMoney(booking.estimatedTotal, booking.currency) : "Price on Request"}
                </dd>
                <p className="mt-1 text-sm text-slate-500">
                  {booking.estimatedTotal
                    ? "This estimate is based on the listed starting price. WiseAfrica confirms your final price before payment."
                    : "We will send you a quotation for your group."}
                </p>
              </div>
            </dl>
          )}

          <h2 className="mt-10 text-xl font-bold text-navy-900">What happens next</h2>
          <ol className="mt-4 space-y-4">
            <li className="flex gap-3">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-ocean-600" aria-hidden="true" />
              <p className="text-slate-700">
                <strong className="text-navy-900">We check availability and confirm your final price</strong> by email or
                WhatsApp, taking into account dates, guests, park or marine fees and transport.
              </p>
            </li>
            <li className="flex gap-3">
              <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-ocean-600" aria-hidden="true" />
              <p className="text-slate-700">
                <strong className="text-navy-900">You receive a secure online payment link (card or mobile money).</strong>{" "}
                {settings.paymentTerms ||
                  `A ${settings.depositPercent}% deposit secures your booking once the final price is confirmed.`}
              </p>
            </li>
            <li className="flex gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-ocean-600" aria-hidden="true" />
              <p className="text-slate-700">
                <strong className="text-navy-900">Your booking is confirmed</strong> once the deposit is received. See our{" "}
                <Link href="/terms" className="font-semibold text-navy-800 underline underline-offset-2">
                  booking and cancellation terms
                </Link>
                .
              </p>
            </li>
          </ol>

          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn bg-whatsapp px-5 py-3 text-white hover:brightness-110">
                <WhatsAppIcon className="h-4 w-4" /> Message us on WhatsApp
              </a>
            )}
            <Link href="/zanzibar-tours" className="btn btn-outline px-5 py-3">
              Keep exploring
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
