import type { NextRequest } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import { getGatewayFor, GatewayNotConfiguredError } from "@/lib/gateway";
import { findPaymentForProvider, reconcilePayment } from "@/lib/gateway/service";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BODY = 256 * 1024;
const LOG_PROVIDER = "paygrid";

function selectedHeaders(h: Headers) {
  const keep = ["content-type", "user-agent", "x-meetpay-timestamp", "x-meetpay-delivery-id", "x-forwarded-for", "x-real-ip"];
  const out: Record<string, string> = {};
  for (const k of keep) {
    const v = h.get(k);
    if (v) out[k] = v.slice(0, 300);
  }
  out["x-meetpay-signature"] = h.get("x-meetpay-signature") ? "present" : "absent";
  return out;
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * PayGrid webhook. Signature (X-MeetPay-Signature over the RAW body, ±5 min) is verified first;
 * the event is then only a trigger: we re-query PayGrid server-to-server and apply idempotently.
 */
export async function POST(req: NextRequest) {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_BODY) return json({ error: "payload too large" }, 413);
  const rawBody = await req.text();
  if (rawBody.length > MAX_BODY) return json({ error: "payload too large" }, 413);
  const headers = selectedHeaders(req.headers);

  let gateway;
  try {
    gateway = getGatewayFor("paygrid");
  } catch (e) {
    if (e instanceof GatewayNotConfiguredError) return json({ error: "not configured" }, 503);
    throw e;
  }

  const parsed = await gateway.parseWebhook({ rawBody, headers: req.headers });
  if (!parsed.valid) {
    await db.insert(webhookEvents).values({
      provider: LOG_PROVIDER,
      payload: { rejected: true, reason: parsed.reason, body_excerpt: rawBody.slice(0, 2000) },
      headers,
      processed: true,
      result: `rejected: ${parsed.reason}`,
    });
    if (parsed.reason === "no_secret") console.error("[payments] PAYGRID_WEBHOOK_SECRET is not set — webhooks are rejected; relying on reconciliation.");
    return json({ error: "invalid signature" }, 401);
  }

  const [row] = await db
    .insert(webhookEvents)
    .values({
      provider: LOG_PROVIDER,
      orderId: (parsed.reference || parsed.providerPaymentId || "").slice(0, 80) || null,
      payload: { ...parsed.payload, _gateway: gateway.name },
      headers,
      processed: false,
    })
    .returning({ id: webhookEvents.id });
  const finish = async (result: string, status = 200) => {
    await db.update(webhookEvents).set({ processed: true, result }).where(eq(webhookEvents.id, row.id));
    return json(status === 200 ? { received: true } : { error: "internal error" }, status);
  };

  try {
    if (parsed.isTest) return await finish("test event acknowledged");
    if (!parsed.event.startsWith("payment.") && parsed.event !== "transaction.callback") return await finish(`ignored event ${parsed.event}`);

    if (parsed.eventId) {
      const [dup] = await db
        .select({ id: webhookEvents.id })
        .from(webhookEvents)
        .where(
          and(
            eq(webhookEvents.provider, LOG_PROVIDER),
            eq(webhookEvents.processed, true),
            ne(webhookEvents.id, row.id),
            sql`${webhookEvents.payload}->>'event_id' = ${parsed.eventId}`,
            sql`coalesce(${webhookEvents.result}, '') not like 'error%'`,
          ),
        )
        .limit(1);
      if (dup) return await finish(`duplicate event (first seen in #${dup.id}); no-op`);
    }

    const payment = await findPaymentForProvider(parsed.providerPaymentId, parsed.reference);
    if (!payment) return await finish("unknown payment; logged only");

    const outcome = await reconcilePayment(payment.id, "webhook", {
      providerPaymentId: parsed.providerPaymentId ?? undefined,
      force: true,
    });
    return await finish(`payment #${payment.id}: ${outcome} (reported ${parsed.reportedStatus ?? "?"}; verified with ${gateway.name})`);
  } catch (e) {
    console.error("[payments] webhook processing failed", e);
    // 500 so PayGrid retries; no internals in the response
    return finish(`error: ${e instanceof Error ? e.message.slice(0, 200) : "unknown"}`, 500);
  }
}
