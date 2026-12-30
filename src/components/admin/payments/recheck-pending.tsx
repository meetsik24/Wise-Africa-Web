"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Asks the payment provider about unfinished payments when staff open the page, in case a
 * notification never arrived. The scheduled job (vercel.json) only runs once a day.
 */
export function RecheckPending() {
  const router = useRouter();
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/payments/reconcile", { method: "POST", signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.summary?.applied) router.refresh();
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [router]);
  return null;
}
