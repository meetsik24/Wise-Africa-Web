"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Smartphone, XCircle } from "lucide-react";

type Status = "pending" | "completed" | "failed" | "cancelled" | "expired" | "closed" | "none" | "not_found" | "rate_limited" | "error";

const MAX_WAIT_MS = 4 * 60 * 1000;

export function StatusPoller({
  token,
  amountLabel,
  mobile,
  simulatorUrl,
  provider,
}: {
  token: string;
  amountLabel: string;
  mobile: boolean;
  simulatorUrl: string | null;
  provider: string;
}) {
  const [status, setStatus] = useState<Status>("pending");
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const tick = async (n: number) => {
      let next: Status = "error";
      try {
        const res = await fetch(`/api/payments/status?token=${encodeURIComponent(token)}`, { cache: "no-store" });
        next = ((await res.json()) as { status: Status }).status;
      } catch {
        next = "error";
      }
      if (stop) return;
      const keepPolling = next === "pending" || next === "none" || next === "rate_limited" || next === "error";
      if (!keepPolling) {
        setStatus(next);
        return;
      }
      if (Date.now() - started > MAX_WAIT_MS) {
        setGaveUp(true);
        return;
      }
      // 3 s at first, then back off to 10 s
      timer = setTimeout(() => tick(n + 1), n < 10 ? 3000 : 10000);
    };
    tick(0);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [token]);

  if (status === "completed") {
    return (
      <div className="mt-2">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" />
        <h1 className="mt-3 font-display text-2xl font-bold text-navy-900">Payment confirmed. Thank you!</h1>
        <p className="mt-2 text-slate-600">
          We received {amountLabel}. Our team will be in touch with your booking confirmation and trip details.
        </p>
        <Link href="/" className="btn btn-primary mt-6">
          Back to WiseAfrica
        </Link>
      </div>
    );
  }
  if (status === "failed" || status === "cancelled" || status === "expired" || status === "closed" || status === "not_found") {
    const msg =
      status === "failed"
        ? "Your payment was declined. You have not been charged."
        : status === "cancelled"
          ? "The payment was cancelled. You have not been charged."
          : status === "expired"
            ? "The checkout timed out before the payment was completed."
            : "This payment link is no longer active.";
    return (
      <div className="mt-2">
        <XCircle className="h-10 w-10 text-red-500" />
        <h1 className="mt-3 font-display text-2xl font-bold text-navy-900">Payment not completed</h1>
        <p className="mt-2 text-slate-600">{msg}</p>
        {status !== "closed" && status !== "not_found" && (
          <Link href={`/pay/${token}`} className="btn btn-gold mt-6">
            Try again
          </Link>
        )}
      </div>
    );
  }
  return (
    <div className="mt-2" aria-live="polite">
      {mobile ? <Smartphone className="h-10 w-10 text-navy-700" /> : <Loader2 className="h-10 w-10 animate-spin text-navy-700" />}
      <h1 className="mt-3 font-display text-2xl font-bold text-navy-900">{mobile ? "Check your phone" : "Verifying your payment…"}</h1>
      <p className="mt-2 text-slate-600">
        {mobile
          ? `Approve the ${amountLabel} request on your phone by entering your mobile money PIN. This page updates automatically.`
          : `We're confirming your payment directly with ${provider}. This usually takes a few seconds, so please keep this page open.`}
      </p>
      {gaveUp && (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          We haven&apos;t received a confirmation yet. If you completed the payment, there&apos;s nothing more to do. We&apos;ll confirm by email or WhatsApp once it
          arrives. <Link className="font-semibold underline" href={`/pay/${token}`}>Back to the payment page</Link>
        </p>
      )}
      {simulatorUrl && (
        <p className="mt-4 rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">
          TEST MODE: <Link className="font-semibold underline" href={simulatorUrl}>open the simulated phone</Link> to approve or decline.
        </p>
      )}
    </div>
  );
}
