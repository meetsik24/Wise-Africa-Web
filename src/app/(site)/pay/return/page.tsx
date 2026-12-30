import Link from "next/link";
import { isValidPublicToken } from "@/lib/gateway/util";
import { getLinkByToken, latestAttempt } from "@/lib/gateway/service";
import { isSimulatorActive, providerName } from "@/lib/gateway";
import { formatMoney } from "@/lib/format";
import { StatusPoller } from "./status-poller";

/**
 * Customer lands here after checkout. This page NEVER marks anything paid: it shows
 * "Verifying…" and polls /api/payments/status, which re-queries the provider server-to-server.
 */
export default async function PayReturnPage({ searchParams }: PageProps<"/pay/return">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const link = isValidPublicToken(token) ? await getLinkByToken(token) : null;
  if (!link || !link.booking) {
    return (
      <div className="card p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-navy-900">Payment link not found</h1>
        <p className="mt-2 text-slate-600">Please use the link WiseAfrica sent you, or contact us.</p>
        <Link href="/" className="btn btn-primary mt-6">
          Back to home
        </Link>
      </div>
    );
  }
  const last = latestAttempt(link.payment);
  const simUrl = isSimulatorActive() && link.payment.provider === "paygrid" && last?.provider_payment_id && last.method === "mobile" ? `/pay/simulator/${last.provider_payment_id}` : null;
  return (
    <div className="card p-6 sm:p-8">
      <p className="text-xs font-semibold tracking-wider text-ocean-600 uppercase">Booking {link.booking.reference}</p>
      <StatusPoller
        token={token}
        amountLabel={formatMoney(link.payment.amount, link.payment.currency)}
        mobile={last?.method === "mobile"}
        simulatorUrl={simUrl}
        provider={providerName(link.payment.provider)}
      />
    </div>
  );
}
