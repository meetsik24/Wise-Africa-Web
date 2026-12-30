import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, Lock, XCircle } from "lucide-react";
import { getSettings } from "@/lib/server/common";
import { formatDate, formatDateTime, formatMoney, whatsappLink } from "@/lib/format";
import { isOnlineProvider, providerName, resolveGateway } from "@/lib/gateway";
import { isValidPublicToken } from "@/lib/gateway/util";
import { attemptsOf, getLinkByToken, latestAttempt, publicStatus } from "@/lib/gateway/service";
import { countryOptions, countryToIso } from "@/lib/gateway/countries";
import { splitName } from "@/lib/gateway/paygrid-core";
import { CheckoutForm } from "./checkout-form";

export default async function PayPage({ params }: PageProps<"/pay/[token]">) {
  const { token } = await params;
  if (!isValidPublicToken(token)) notFound();
  const link = await getLinkByToken(token);
  if (!link || !link.booking || !isOnlineProvider(link.payment.provider)) notFound();
  const { payment: p, booking: b, customer: c } = link;
  const s = await getSettings();
  const status = publicStatus(p);
  const wa = whatsappLink(s.whatsapp, `Hello WiseAfrica, about my payment for booking ${b.reference}.`);
  const contact = (
    <p className="mt-4 text-sm text-slate-600">
      Questions? {wa && <a className="font-semibold text-whatsapp underline" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp us</a>}
      {wa && s.email && " or "}
      {s.email && <a className="font-semibold text-navy-700 underline" href={`mailto:${s.email}?subject=${encodeURIComponent(`Payment ${b.reference}`)}`}>email {s.email}</a>}
      {!wa && !s.email && "Contact WiseAfrica."}
    </p>
  );

  const summary = (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
      <dt className="text-slate-500">Booking reference</dt>
      <dd className="font-semibold text-navy-900">{b.reference}</dd>
      <dt className="text-slate-500">Tour / package</dt>
      <dd className="text-navy-900">{b.packageName}</dd>
      <dt className="text-slate-500">Travel date</dt>
      <dd className="text-navy-900">{formatDate(b.travelDate)}</dd>
      <dt className="text-slate-500">Guests</dt>
      <dd className="text-navy-900">{b.guests}</dd>
      {b.confirmedTotal && (
        <>
          <dt className="text-slate-500">Confirmed total</dt>
          <dd className="text-navy-900">{formatMoney(b.confirmedTotal, b.currency)}</dd>
        </>
      )}
      <dt className="text-slate-500">Amount due now</dt>
      <dd className="text-lg font-bold text-navy-900">{formatMoney(p.amount, p.currency)}</dd>
    </dl>
  );

  if (status === "completed" || status === "closed") {
    const done = status === "completed";
    return (
      <div className="card p-6 sm:p-8">
        <div className="flex items-center gap-3">
          {done ? <CheckCircle2 className="h-8 w-8 text-emerald-600" /> : <XCircle className="h-8 w-8 text-slate-400" />}
          <h1 className="font-display text-2xl font-bold text-navy-900">{done ? "Payment received. Thank you!" : "This payment link is no longer active"}</h1>
        </div>
        <p className="mt-3 text-slate-600">
          {done
            ? `We have received ${formatMoney(p.amount, p.currency)} for booking ${b.reference}${p.verifiedAt ? ` on ${formatDateTime(p.verifiedAt)}` : ""}.`
            : "It has expired or was cancelled. Please contact us and we will send you a new link."}
        </p>
        <div className="mt-6 border-t border-slate-100 pt-6">{summary}</div>
        {contact}
      </div>
    );
  }

  const last = latestAttempt(p);
  const name = splitName(c?.name ?? "");
  const tzs = p.currency === "TZS";
  // Same rule as startCheckoutCore: a link nobody has paid on yet uses the current provider.
  const active = resolveGateway();
  const provider = active.mode !== "unconfigured" && !attemptsOf(p).some((a) => a.provider_payment_id) ? active.provider : link.payment.provider;
  const hosted = provider === "pesapal";
  return (
    <div className="space-y-6">
      <div className="card p-6 sm:p-8">
        <p className="text-xs font-semibold tracking-wider text-ocean-600 uppercase">{s.companyName}</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-navy-900">Payment request</h1>
        <p className="mt-1 text-sm text-slate-500">
          {c?.name ? `For ${name.firstname}. ` : ""}Link valid until {formatDateTime(p.expiresAt)}.
        </p>
        <div className="mt-6">{summary}</div>
        {(s.paymentTerms || s.cancellationPolicy) && (
          <div className="mt-6 space-y-2 rounded-lg bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
            {s.paymentTerms && <p><strong>Payment terms.</strong> {s.paymentTerms}</p>}
            {s.cancellationPolicy && <p><strong>Cancellation policy.</strong> {s.cancellationPolicy}</p>}
          </div>
        )}
      </div>

      {(status === "failed" || status === "cancelled" || status === "expired") && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {status === "failed" ? "Your last payment attempt was declined." : status === "expired" ? "Your last checkout timed out." : "Your last payment attempt was cancelled."} You can try again below. You have not been charged for it.
        </div>
      )}
      {status === "pending" && last && (
        <div className="flex gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            A payment is in progress.{" "}
            <Link className="font-semibold underline" href={`/pay/return?token=${token}`}>Check its status</Link> before trying again, to avoid paying twice.
          </span>
        </div>
      )}

      <div className="card p-6 sm:p-8">
        <h2 className="flex items-center gap-2 font-semibold text-navy-900">
          <Lock className="h-4 w-4 text-emerald-600" /> Pay securely with {providerName(provider)}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {hosted
            ? "Choose card or mobile money on Pesapal's secure page. WiseAfrica never sees or stores your payment details."
            : "You enter card details on PayGrid's secure page. WiseAfrica never sees or stores them."}
        </p>
        <CheckoutForm
          token={token}
          provider={providerName(provider)}
          hosted={hosted}
          amountLabel={formatMoney(p.amount, p.currency)}
          allowMobile={!hosted && tzs && Number(p.amount) >= 500}
          mobileNote={hosted || tzs ? null : "Mobile money (M-Pesa, Mixx, Airtel Money…) is available for payments in TZS. Contact us if you prefer to pay that way."}
          countries={countryOptions()}
          defaults={{
            firstname: c?.name ? name.firstname : "",
            lastname: c?.name ? name.lastname : "",
            email: c?.email ?? "",
            phone: c?.phone || c?.whatsapp || "",
            country: countryToIso(c?.country) ?? "",
          }}
        />
      </div>
      {contact}
    </div>
  );
}
