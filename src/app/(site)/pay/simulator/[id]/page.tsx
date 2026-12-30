import { notFound } from "next/navigation";
import { isSimulatorActive } from "@/lib/gateway";
import { getSimPayment } from "@/lib/gateway/simulator";
import { formatMoney } from "@/lib/format";
import { simulatorAction } from "../actions";

/** TEST MODE only: stands in for PayGrid's hosted card page / the customer's phone. */
export default async function SimulatorPage({ params, searchParams }: PageProps<"/pay/simulator/[id]">) {
  if (!isSimulatorActive()) notFound();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = await getSimPayment(id);
  if (!p) notFound();
  const open = p.status === "pending";
  const btn = (outcome: string, label: string, cls: string) => (
    <form action={simulatorAction}>
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="outcome" value={outcome} />
      <button className={`btn w-full ${cls}`}>{label}</button>
    </form>
  );
  return (
    <div className="card overflow-hidden">
      <div className="bg-slate-800 px-6 py-4 text-white">
        <p className="text-xs tracking-widest text-amber-300 uppercase">Simulated PayGrid {p.type === "card" ? "card checkout" : "mobile money prompt"}</p>
        <p className="mt-1 text-2xl font-bold">{formatMoney(p.amount, p.currency)}</p>
        <p className="text-sm text-slate-300">
          Reference {p.reference} · {p.customer_name} · {p.phone}
        </p>
      </div>
      <div className="space-y-3 p-6">
        <p className="text-sm text-slate-600">
          Status at the simulated gateway: <strong>{p.status}</strong>. Each button updates the simulated gateway and sends a signed{" "}
          <code>payment.*</code> webhook to <code>/api/payments/paygrid/webhook</code>, exactly like PayGrid.
        </p>
        {sp.sent && <p className="rounded bg-blue-50 p-2 text-sm text-blue-800">Webhook re-sent ({String(sp.sent)}).</p>}
        {open ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {btn("success", "Pay (simulate success)", "btn-primary")}
            {btn("fail", "Fail (card declined)", "btn-danger")}
            {btn("cancel", "Cancel", "btn-outline")}
            {btn("expire", "Let it expire", "btn-outline")}
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {btn("resend", "Re-send same webhook (duplicate)", "btn-outline")}
            {btn("tampered", "Send tampered webhook (bad signature)", "btn-outline")}
          </div>
        )}
      </div>
    </div>
  );
}
