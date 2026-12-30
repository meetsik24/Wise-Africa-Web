import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import type { CheckoutResult, GatewayPaymentState, PaymentGateway, StatusResult } from "./types";
import { parseVerifiedEvent, signWebhook, verifyWebhookSignature } from "./paygrid-core";

/**
 * Local simulated PayGrid (TEST MODE): used only when PAYGRID_API_KEY is missing and
 * NODE_ENV !== "production". It mimics PayGrid's behaviour (UUID ids, ~30 min expiry, unique live
 * references, idempotency keys) and delivers webhooks in PayGrid's format, signed with a dev secret,
 * to the real webhook route — so the same signature-verification and re-query code path runs.
 *
 * The simulated gateway "database" lives in `webhook_events` rows with provider = "simulator"
 * (one row per state change, latest wins; order_id = simulated payment id). No schema change.
 */
export const SIMULATOR_PROVIDER = "simulator";
const SIM_TTL_MS = 30 * 60 * 1000;

/** Dev-only signing secret (not a real credential). PAYGRID_WEBHOOK_SECRET is used when set. */
export function simulatorWebhookSecret(): string {
  return process.env.PAYGRID_WEBHOOK_SECRET || "wa-simulator-dev-webhook-secret";
}

type SimStatus = "pending" | "completed" | "failed" | "cancelled" | "expired";

export interface SimPayment {
  id: string;
  reference: string;
  idempotency_key: string;
  type: "card" | "mobile";
  amount: number;
  currency: string;
  phone: string;
  customer_name: string;
  status: SimStatus;
  previous_status: SimStatus | null;
  provider_reference: string | null;
  payment_url: string | null;
  return_url: string;
  cancel_url: string;
  webhook_url: string;
  created_at: string;
  completed_at: string | null;
  last_event_id: string | null;
}

async function save(p: SimPayment, note: string) {
  await db.insert(webhookEvents).values({
    provider: SIMULATOR_PROVIDER,
    orderId: p.id,
    payload: p as unknown as Record<string, unknown>,
    processed: true,
    result: note,
  });
}

export async function getSimPayment(id: string): Promise<SimPayment | null> {
  const [row] = await db
    .select({ payload: webhookEvents.payload })
    .from(webhookEvents)
    .where(and(eq(webhookEvents.provider, SIMULATOR_PROVIDER), eq(webhookEvents.orderId, id)))
    .orderBy(desc(webhookEvents.id))
    .limit(1);
  const p = (row?.payload as SimPayment | undefined) ?? null;
  if (p && p.status === "pending" && Date.now() - Date.parse(p.created_at) > SIM_TTL_MS) {
    return { ...p, previous_status: "pending", status: "expired" };
  }
  return p;
}

async function findBy(field: "idempotency_key" | "reference", value: string): Promise<SimPayment | null> {
  const rows = await db
    .selectDistinctOn([webhookEvents.orderId], { orderId: webhookEvents.orderId })
    .from(webhookEvents)
    .where(and(eq(webhookEvents.provider, SIMULATOR_PROVIDER), sql`${webhookEvents.payload}->>${field} = ${value}`))
    .orderBy(webhookEvents.orderId);
  for (const r of rows) {
    const p = r.orderId ? await getSimPayment(r.orderId) : null;
    if (!p) continue;
    if (field === "idempotency_key") return p;
    if (p.status === "pending" || p.status === "completed") return p; // "live" payments
  }
  return null;
}

function toStatus(p: SimPayment): StatusResult {
  return {
    ok: true,
    providerPaymentId: p.id,
    state: p.status as GatewayPaymentState,
    amount: p.amount,
    currency: p.currency,
    reference: p.reference,
    providerReference: p.provider_reference,
    channel: p.type === "card" ? "card:simcard" : "mobile:simtel",
    raw: { simulated: true, data: p },
  };
}

export const simulatorGateway: PaymentGateway = {
  name: SIMULATOR_PROVIDER,
  label: "Test gateway (PayGrid simulator)",
  testMode: true,

  async createCheckout(input): Promise<CheckoutResult> {
    const replay = await findBy("idempotency_key", input.idempotencyKey);
    if (replay) return { ok: true, providerPaymentId: replay.id, checkoutUrl: replay.payment_url, state: replay.status as GatewayPaymentState, raw: { simulated: true, replay: true } };
    const dup = await findBy("reference", input.reference);
    if (dup) return { ok: true, providerPaymentId: dup.id, checkoutUrl: dup.payment_url, state: dup.status as GatewayPaymentState, raw: { simulated: true, adopted_duplicate_reference: true } };
    if (input.method === "mobile" && input.currency === "TZS" && input.amount < 500) {
      return { ok: false, error: "Mobile money payments must be at least TZS 500.", code: "PAYMENT_FAILED", retryable: false };
    }
    if (input.method === "card" && (!input.customer.address || !input.customer.city || !input.customer.country)) {
      return { ok: false, error: "Some payment details were not accepted. Please check your billing address.", code: "PAYMENT_FAILED", retryable: false };
    }
    const id = randomUUID();
    const origin = new URL(input.webhookUrl).origin;
    const p: SimPayment = {
      id,
      reference: input.reference,
      idempotency_key: input.idempotencyKey,
      type: input.method === "mobile" ? "mobile" : "card",
      amount: input.amount,
      currency: input.currency,
      phone: input.customer.phone,
      customer_name: `${input.customer.firstname} ${input.customer.lastname}`,
      status: "pending",
      previous_status: null,
      provider_reference: null,
      payment_url: input.method === "card" ? `${origin}/pay/simulator/${id}` : null,
      return_url: input.returnUrl,
      cancel_url: input.cancelUrl,
      webhook_url: input.webhookUrl,
      created_at: new Date().toISOString(),
      completed_at: null,
      last_event_id: null,
    };
    await save(p, `simulator: ${p.type} payment created`);
    return { ok: true, providerPaymentId: id, checkoutUrl: p.payment_url, state: "pending", raw: { simulated: true, data: { id, reference: p.reference, status: "pending" } } };
  },

  async getStatus(id): Promise<StatusResult> {
    const p = await getSimPayment(id);
    if (!p) return { ok: false, error: "Payment not found.", notFound: true };
    return toStatus(p);
  },

  async parseWebhook({ rawBody, headers }) {
    const check = verifyWebhookSignature(
      rawBody,
      headers.get("x-meetpay-timestamp"),
      headers.get("x-meetpay-signature"),
      simulatorWebhookSecret(),
    );
    if (!check.ok) return { valid: false, reason: check.reason };
    return parseVerifiedEvent(rawBody);
  },
};

export type SimOutcome = "success" | "fail" | "cancel" | "expire";

/**
 * Simulate the customer finishing (or abandoning) the payment: update the simulated state and
 * deliver a signed PayGrid-format webhook to the real route. Returns where the browser goes next.
 */
export async function simulateOutcome(id: string, outcome: SimOutcome): Promise<{ redirectTo: string; webhookStatus: number }> {
  const p = await getSimPayment(id);
  if (!p) throw new Error("Unknown simulated payment.");
  let current = p;
  if (p.status === "pending") {
    const status: SimStatus = outcome === "success" ? "completed" : outcome === "fail" ? "failed" : outcome === "cancel" ? "cancelled" : "expired";
    current = {
      ...p,
      previous_status: "pending",
      status,
      provider_reference: status === "completed" ? `SIM-${randomUUID().slice(0, 8).toUpperCase()}` : null,
      completed_at: status === "completed" ? new Date().toISOString() : null,
      last_event_id: randomUUID(),
    };
    await save(current, `simulator: ${outcome}`);
  }
  const webhookStatus = await deliverWebhook(current);
  const redirectTo = p.type === "card" && outcome === "cancel" ? p.cancel_url : p.return_url;
  return { redirectTo, webhookStatus };
}

/** (Re)send the webhook for the latest state. Same event_id on re-delivery, like PayGrid retries. */
export async function deliverWebhook(p: SimPayment, opts: { tamper?: boolean } = {}): Promise<number> {
  if (!p.last_event_id || p.status === "pending") return 0;
  const body = JSON.stringify({
    version: "1.0",
    event: `payment.${p.status}`,
    event_id: p.last_event_id,
    transaction_id: p.id,
    merchant_reference: p.reference,
    data: {
      amount: p.amount,
      currency: p.currency,
      status: p.status,
      previous_status: p.previous_status ?? "pending",
      payment_type: p.type,
      provider_reference: p.provider_reference ?? "",
      ...(p.status === "failed" ? { failure_reason: "Simulated decline" } : {}),
      ...(p.completed_at ? { completed_at: p.completed_at } : {}),
    },
    timestamp: new Date().toISOString(),
  });
  const ts = String(Math.floor(Date.now() / 1000));
  const signature = signWebhook(opts.tamper ? body + " " : body, ts, simulatorWebhookSecret());
  const res = await fetch(p.webhook_url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "MeetPay-Webhook/1.0 (simulator)",
      "X-MeetPay-Signature": signature,
      "X-MeetPay-Timestamp": ts,
      "X-MeetPay-Delivery-ID": randomUUID(),
    },
    body,
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  }).catch(() => null);
  return res?.status ?? 0;
}
