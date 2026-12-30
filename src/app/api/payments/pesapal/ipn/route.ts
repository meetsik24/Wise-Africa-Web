import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import { rateLimit } from "@/lib/server/common";
import { asObject, parseIpn } from "@/lib/gateway/pesapal-core";
import { findPaymentForProvider, reconcilePayment } from "@/lib/gateway/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY = 16 * 1024;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Pesapal IPN. It is not signed and carries no result, so it is only a hint: the order must be one
 * of ours, and Pesapal is then asked server-to-server before anything is recorded.
 */
async function handle(req: NextRequest, fields: Record<string, unknown>) {
  if (!(await rateLimit("pesapal-ipn", 120, 60))) return json({ error: "too many requests" }, 429);
  const msg = parseIpn(fields);
  if (!msg.trackingId) return json({ error: "invalid notification" }, 400);

  const reply = (status: 200 | 500) =>
    json({
      orderNotificationType: msg.type,
      orderTrackingId: msg.trackingId,
      orderMerchantReference: msg.reference ?? "",
      status,
    });

  const payment = await findPaymentForProvider(msg.trackingId, msg.reference);
  const [row] = await db
    .insert(webhookEvents)
    .values({
      provider: "pesapal",
      orderId: msg.reference || msg.trackingId,
      payload: { transaction_id: msg.trackingId, reference: msg.reference, type: msg.type, method: req.method },
      headers: { "user-agent": req.headers.get("user-agent")?.slice(0, 300) ?? "" },
      processed: !payment,
      result: payment ? null : "unknown payment; logged only",
    })
    .returning({ id: webhookEvents.id });
  if (!payment) return reply(200);

  let result: string;
  let ok = true;
  try {
    const outcome = await reconcilePayment(payment.id, "webhook", { providerPaymentId: msg.trackingId, force: true });
    ok = outcome !== "gateway_error";
    result = `payment #${payment.id}: ${outcome} (verified with pesapal)`;
  } catch (e) {
    console.error("[payments] Pesapal IPN processing failed", e);
    ok = false;
    result = `error: ${e instanceof Error ? e.message.slice(0, 200) : "unknown"}`;
  }
  await db.update(webhookEvents).set({ processed: true, result }).where(eq(webhookEvents.id, row.id));
  return reply(ok ? 200 : 500);
}

export async function GET(req: NextRequest) {
  return handle(req, Object.fromEntries(req.nextUrl.searchParams));
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "payload too large" }, 413);
  let body: Record<string, unknown> = {};
  try {
    body = asObject(JSON.parse(raw));
  } catch {
    body = Object.fromEntries(new URLSearchParams(raw));
  }
  return handle(req, { ...Object.fromEntries(req.nextUrl.searchParams), ...body });
}
