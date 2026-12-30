"use server";

import { redirect } from "next/navigation";
import { isSimulatorActive } from "@/lib/gateway";
import { deliverWebhook, getSimPayment, simulateOutcome, type SimOutcome } from "@/lib/gateway/simulator";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OUTCOMES: SimOutcome[] = ["success", "fail", "cancel", "expire"];

/** TEST MODE only: act as the customer on the simulated PayGrid page. */
export async function simulatorAction(fd: FormData) {
  if (!isSimulatorActive()) throw new Error("Simulator is disabled.");
  const id = String(fd.get("id") ?? "");
  const what = String(fd.get("outcome") ?? "");
  if (!UUID.test(id)) throw new Error("Invalid simulated payment.");
  if (what === "resend" || what === "tampered") {
    const p = await getSimPayment(id);
    if (p) await deliverWebhook(p, { tamper: what === "tampered" });
    redirect(`/pay/simulator/${id}?sent=${what}`);
  }
  if (!OUTCOMES.includes(what as SimOutcome)) throw new Error("Invalid outcome.");
  const { redirectTo } = await simulateOutcome(id, what as SimOutcome);
  redirect(redirectTo);
}
